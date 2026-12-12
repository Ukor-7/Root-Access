import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';
import './MoonWorkspace.css';
import MoonStudio, { AGENTS, primaryAgent } from './MoonStudio';
import sceneExample from './moon-scene/scene-example.json';
import { siteContextText, siteForApi, siteFromVision } from './moon-scene/siteScene';

// Tiempo de la animación de absorción del Event Horizon antes de abrir el Studio.
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const TRANSITION_MS = 2400;
const PHOTO_TYPES = ['image/jpeg','image/png','image/webp'];
const PHOTO_MAX = 10*1024*1024;
const MAX_MESSAGE = 12000;
const detail = (error, fallback) => typeof error?.response?.data?.detail === 'string' ? error.response.data.detail : fallback;

// Contexto visual: nunca aporta medidas reales (la foto no tiene escala).
function visionContext(a) {
  if(!a) return '';
  const fmt = (label, items) => Array.isArray(items) && items.length ? `${label}: ${items.slice(0,10).join(', ')}.` : '';
  return ['\n\nContexto de fotografía del sitio (análisis visual preliminar, sin escala; no usar para deducir dimensiones reales):',
    a.terrain_type ? `Tipo de terreno: ${a.terrain_type}.` : '',
    fmt('Elementos visibles', a.visible_elements), fmt('Obstáculos', a.obstacles),
    fmt('Zonas disponibles', a.available_zones), fmt('Recomendaciones', a.suggested_objects)].filter(Boolean).join('\n').slice(0,3000);
}

function answersContext(rounds) {
  if(!rounds.length) return '';
  return '\n\nAclaraciones proporcionadas por el usuario:\n' + rounds.map((r, i) =>
    `Ronda ${i + 1}${r.question ? ` — Pregunta: ${r.question}` : ''}\n` + r.answers.map((a) => `- ${a.label}: ${a.value}`).join('\n')).join('\n');
}

// Solicitud original + foto + terreno + respuestas; si excede el límite se recorta el contexto, nunca las respuestas.
function buildMessage(session, vision, site) {
  const original = session.original.trim();
  const answers = answersContext(session.rounds);
  const context = visionContext(vision) + siteContextText(site);
  const room = MAX_MESSAGE - original.length - answers.length;
  return (original + context.slice(0, Math.max(0, room)) + answers).slice(0, MAX_MESSAGE);
}

export default function MoonWorkspace({ LegacyApp }) {
  const frame = useRef(null);
  const busy = useRef(false);
  const improving = useRef(false);
  const vision = useRef(null);
  const siteRef = useRef(null);
  const photoToken = useRef(0);
  const session = useRef(null);
  const [visionResult,setVisionResult] = useState(null);
  const [site,setSiteState] = useState(null);
  const [photoUrl,setPhotoUrl] = useState(null);
  const [result,setResult] = useState(null);
  const [running,setRunning] = useState(false);
  const [runError,setRunError] = useState(null);
  const [tools,setTools] = useState(false);
  const [sceneDemo,setSceneDemo] = useState(false);
  const openTimer = useRef(0);
  const send = (message) => frame.current?.contentWindow?.postMessage(message,window.location.origin);
  const setSite = (s) => {siteRef.current = s; setSiteState(s);};

  const replacePhoto = (url) => setPhotoUrl((old) => {if(old) URL.revokeObjectURL(old); return url;});

  // Ejecuta (o re-ejecuta) el proyecto con todo el contexto de la sesión.
  const runProject = useCallback(async ({fromCover=false} = {}) => {
    if(busy.current || !session.current) return;
    busy.current = true; setRunning(true); setRunError(null);
    try {
      const message = buildMessage(session.current, vision.current, siteRef.current);
      const payload = {message};
      const apiSite = siteForApi(siteRef.current);
      if(apiSite) payload.site = apiSite;
      const {data} = await api.post('/api/ai/execute-project', payload, {timeout:660000});
      const p = data.project;
      const agent = AGENTS[primaryAgent(data)];
      const text = data.classification?.needs_clarification
        ? `${AGENTS.ques.name} necesita más información para continuar.`
        : p?.deliverables?.length ? `Proyecto generado por ${agent.name}.` : 'Revisa los datos solicitados en Moon Root Studio.';
      if(fromCover) {
        // Animación de absorción solo con un resultado real; el Studio abre al terminar.
        send({type:'moon:result',ok:true,text});
        clearTimeout(openTimer.current);
        openTimer.current = setTimeout(() => setResult(data), reducedMotion() ? 0 : TRANSITION_MS);
      } else {
        setResult(data);
      }
    } catch(error) {
      const text = detail(error, 'No fue posible generar el proyecto. Verifica el backend e inténtalo de nuevo.');
      if(fromCover) send({type:'moon:result',ok:false,error:true,text}); else setRunError(text);
    } finally {busy.current = false; setRunning(false);}
  }, []);

  useEffect(() => {
    async function receive(event) {
      if(event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if(event.data?.type === 'moon:tools') {setTools(true);return;}
      if(event.data?.type === 'moon:scene') {setSceneDemo(true);return;}
      if(event.data?.type === 'moon:photo-clear') {
        photoToken.current++; vision.current=null; setVisionResult(null); setSite(null); replacePhoto(null); return;
      }
      if(event.data?.type === 'moon:photo') {
        const file = event.data.file;
        if(!(file instanceof File) || !PHOTO_TYPES.includes(file.type) || file.size > PHOTO_MAX) {send({type:'moon:vision',status:'error',text:'Fotografía no válida: usa JPG, PNG o WEBP de máximo 10 MB.'});return;}
        const token = ++photoToken.current;
        vision.current = null; setVisionResult(null); setSite(null);
        replacePhoto(URL.createObjectURL(file));
        send({type:'moon:vision',status:'processing'});
        const form = new FormData();
        form.append('image', file, file.name);
        form.append('message', typeof event.data.message === 'string' ? event.data.message.slice(0,MAX_MESSAGE) : '');
        try {
          const {data} = await api.post('/api/vision/analyze', form, {timeout:300000});
          if(token !== photoToken.current) return;
          vision.current = data.analysis; setVisionResult(data.analysis); setSite(siteFromVision(data.analysis));
          send({type:'moon:vision',status:'done',analysis:data.analysis});
        } catch(error) {
          if(token !== photoToken.current) return;
          send({type:'moon:vision',status:'error',text:detail(error,'No se pudo analizar la fotografía.')+' Puedes continuar solo con texto.'});
        }
        return;
      }
      if(event.data?.type === 'moon:improve') {
        const text = event.data.message;
        if(improving.current) return;
        if(typeof text !== 'string' || text.trim().length < 5 || text.length > MAX_MESSAGE) {send({type:'moon:improved',error:'Escribe una solicitud de 5 a 12000 caracteres.'});return;}
        improving.current = true;
        try {
          const {data} = await api.post('/api/ai/improve-prompt',{message:text.trim()},{timeout:200000});
          send({type:'moon:improved',suggestion:data.suggestion});
        } catch(error) {
          send({type:'moon:improved',error:detail(error,'No fue posible mejorar la solicitud. Puedes continuar con tu texto original.')});
        } finally {improving.current=false;}
        return;
      }
      if(event.data?.type !== 'moon:generate' || busy.current) return;
      const message = event.data.message;
      if(typeof message !== 'string' || message.trim().length < 5 || message.length > MAX_MESSAGE) {send({type:'moon:result',text:'Escribe una descripción de 5 a 12000 caracteres.'});return;}
      // Nueva solicitud: conserva foto y análisis, reinicia aclaraciones.
      session.current = {original: message.trim(), rounds: []};
      setResult(null);
      runProject({fromCover: true});
    }
    window.addEventListener('message',receive);
    return ()=>{window.removeEventListener('message',receive);clearTimeout(openTimer.current);};
  },[runProject]);

  const closeStudio = () => {setResult(null);setRunError(null);send({type:'moon:reset'});};

  function continueProject(round) {
    if(!session.current) return;
    session.current = {...session.current, rounds: [...session.current.rounds, round]};
    runProject();
  }

  return <main className="moon-shell">
    <iframe ref={frame} className="moon-cover" title="Moon Root" src={`${import.meta.env.BASE_URL}moon-event-horizon.html`}/>
    {result && <MoonStudio result={result} session={session.current} photoUrl={photoUrl} vision={visionResult} site={site} onSiteChange={setSite}
      running={running} runError={runError} onRetry={()=>runProject()} onContinue={continueProject}
      onRegenerate={session.current ? ()=>runProject() : null} onClose={closeStudio}
      onProjectChange={(project)=>setResult((r)=>r ? {...r, project} : r)}/>}
    {tools && <section className="moon-tools"><header className="moon-result-header"><strong>Herramientas existentes</strong><button onClick={()=>setTools(false)}>Volver a portada</button></header><LegacyApp/></section>}
    {sceneDemo && <MoonStudio demoScene={sceneExample} onClose={()=>setSceneDemo(false)}/>}
  </main>;
}
