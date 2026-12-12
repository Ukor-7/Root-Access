"""
Adaptador EXPERIMENTAL de Codex CLI para la demostracion local de Moon Root.

- Desactivado por defecto: solo se registra con CODEX_DEMO_ENABLED=true.
- Usa la sesion local de Codex CLI del desarrollador: NO debe exponerse
  como servicio publico (la API lo restringe a localhost).
- Codex se ejecuta sin shell, con sandbox read-only, en un directorio
  temporal vacio, sin configuracion de usuario (sin MCP/plugins), con las
  herramientas desactivadas y sin persistir la sesion.
- Si Codex intenta usar cualquier herramienta, la respuesta se descarta
  (fail-closed).
"""

import asyncio
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from backend.app.ai.provider import AIProvider


# Herramientas/funciones de Codex que se desactivan durante la generacion.
DISABLED_FEATURES = (
    "shell_tool",
    "unified_exec",
    "apps",
    "plugins",
    "browser_use",
    "browser_use_external",
    "in_app_browser",
    "computer_use",
    "image_generation",
    "view_image",
    "hooks",
    "multi_agent",
    "tool_suggest",
    "goals",
    "sleep_tool",
)

# Unicos tipos de evento permitidos en la salida JSONL de Codex.
ALLOWED_ITEM_TYPES = {"agent_message", "reasoning"}

# Variables de entorno que no deben llegar al proceso de Codex.
SENSITIVE_ENV_MARKERS = (
    "API_KEY",
    "TOKEN",
    "SECRET",
    "PASSWORD",
    "DATABASE_URL",
)

_RUN_LOCK = asyncio.Semaphore(1)


def _resolve_codex_binary() -> str:
    configured = os.getenv("CODEX_BIN")

    if configured:
        if not Path(configured).is_file():
            raise ValueError(f"CODEX_BIN no existe: {configured}")
        return configured

    found = shutil.which("codex")

    if not found:
        raise ValueError("Codex CLI no esta instalado o no esta en PATH.")

    # En Windows npm instala un shim .cmd que pasaria por cmd.exe.
    # Se usa el ejecutable nativo para evitar cualquier shell.
    if found.lower().endswith((".cmd", ".bat", ".ps1")) or not Path(
        found
    ).suffix:
        npm_dir = Path(found).parent
        candidates = list(
            (npm_dir / "node_modules" / "@openai" / "codex").glob(
                "node_modules/@openai/codex-*/vendor/*/bin/codex.exe"
            )
        )

        if os.name == "nt":
            if not candidates:
                raise ValueError(
                    "No se encontro codex.exe nativo. Define CODEX_BIN."
                )
            return str(candidates[0])

    return found


def _safe_environment() -> dict:
    return {
        key: value
        for key, value in os.environ.items()
        if not any(
            marker in key.upper() for marker in SENSITIVE_ENV_MARKERS
        )
    }


class CodexProvider(AIProvider):

    def __init__(self):
        self.binary = _resolve_codex_binary()
        self.model = os.getenv("CODEX_MODEL") or None
        self.timeout = int(os.getenv("CODEX_TIMEOUT_SECONDS", "120"))
        # Menor razonamiento = respuesta mas rapida (low|medium|high).
        self.reasoning_effort = os.getenv("CODEX_REASONING_EFFORT", "low")

    def _build_command(self, workdir: str, output_file: str, model,
                       image_paths=()):
        command = [
            self.binary,
            "exec",
            "--json",
            "--ephemeral",
            "--skip-git-repo-check",
            "--ignore-user-config",
            "--ignore-rules",
            "--sandbox",
            "read-only",
            "--cd",
            workdir,
            "--color",
            "never",
            "-c",
            'web_search="disabled"',
            "--output-last-message",
            output_file,
        ]

        for feature in DISABLED_FEATURES:
            command += ["--disable", feature]

        if model:
            command += ["--model", model]

        if self.reasoning_effort:
            command += [
                "-c",
                f'model_reasoning_effort="{self.reasoning_effort}"',
            ]

        for path in image_paths:
            command += ["--image", path]

        command.append("-")  # prompt por entrada estandar
        return command

    def _run(self, prompt: str, model, images=()) -> str:
        # Directorio temporal unico y vacio: Codex no arranca en el repo.
        with tempfile.TemporaryDirectory(prefix="moon-codex-") as workdir:
            output_file = os.path.join(workdir, "respuesta.txt")

            image_paths = []
            for i, data in enumerate(images):
                path = os.path.join(workdir, f"imagen_{i}.jpg")
                with open(path, "wb") as fh:
                    fh.write(data)
                image_paths.append(path)

            command = self._build_command(
                workdir, output_file, model, image_paths
            )

            try:
                completed = subprocess.run(
                    command,
                    input=prompt,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=self.timeout,
                    cwd=workdir,
                    env=_safe_environment(),
                    shell=False,
                    creationflags=getattr(
                        subprocess, "CREATE_NO_WINDOW", 0
                    ),
                )
            except subprocess.TimeoutExpired as exc:
                raise RuntimeError(
                    f"Codex excedio el tiempo limite de {self.timeout} s."
                ) from exc
            except OSError as exc:
                raise RuntimeError(
                    f"No fue posible ejecutar Codex CLI: {exc}"
                ) from exc

            self._verify_isolation(completed.stdout)

            if completed.returncode != 0:
                raise RuntimeError(
                    f"Codex termino con codigo {completed.returncode}: "
                    f"{completed.stderr[-1500:]}"
                )

            if not os.path.isfile(output_file):
                raise RuntimeError("Codex no genero archivo de respuesta.")

            with open(output_file, encoding="utf-8", errors="replace") as fh:
                content = fh.read().strip()

        if not content:
            raise RuntimeError("Codex devolvio una respuesta vacia.")

        return content

    @staticmethod
    def _verify_isolation(stdout: str):
        """Fail-closed: cualquier uso de herramientas invalida la respuesta."""
        for line in stdout.splitlines():
            line = line.strip()

            if not line.startswith("{"):
                continue

            try:
                event = json.loads(line)
            except json.JSONDecodeError:
                continue

            item = event.get("item")

            if isinstance(item, dict):
                item_type = item.get("type")

                if item_type not in ALLOWED_ITEM_TYPES:
                    raise RuntimeError(
                        "Codex intento usar una herramienta "
                        f"({item_type}); respuesta descartada."
                    )

    @staticmethod
    def _extract_json(text: str) -> str:
        cleaned = text.strip()

        if cleaned.startswith("```"):
            cleaned = cleaned.split("\n", 1)[-1]
            cleaned = cleaned.rsplit("```", 1)[0].strip()

        start = cleaned.find("{")
        end = cleaned.rfind("}")

        if start == -1 or end <= start:
            raise ValueError("Codex no devolvio un objeto JSON.")

        candidate = cleaned[start:end + 1]

        try:
            parsed = json.loads(candidate)
        except json.JSONDecodeError as exc:
            raise ValueError(f"JSON invalido de Codex: {exc}") from exc

        if not isinstance(parsed, dict):
            raise ValueError("Codex no devolvio un objeto JSON.")

        return candidate

    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        model: str | None = None,
        images: list[bytes] | None = None,
    ) -> str:

        prompt = (
            "Eres un generador de texto. No uses herramientas, no ejecutes "
            "comandos y no leas archivos. Responde solo con el JSON pedido.\n\n"
            "=== INSTRUCCIONES DEL SISTEMA ===\n"
            f"{system_prompt}\n\n"
            "=== SOLICITUD ===\n"
            f"{user_prompt}\n"
        )

        async with _RUN_LOCK:
            raw = await asyncio.to_thread(
                self._run, prompt, model or self.model, images or ()
            )

        return self._extract_json(raw)
