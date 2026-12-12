from decimal import Decimal

from backend.app.schemas.lotification import LotificationRequest


def generate_lotification(request: LotificationRequest) -> dict:

    length = Decimal(str(request.length))
    width = Decimal(str(request.width))

    lot_width = Decimal(str(request.lot_width))
    lot_depth = Decimal(str(request.lot_depth))
    road_width = Decimal(str(request.road_width))

    total_area = length * width

    road_start = (width - road_width) / 2
    road_end = road_start + road_width

    lots_per_side = int(length // lot_width)

    lots = []

    for side in ("north", "south"):

        if side == "north":
            y = road_start - lot_depth
        else:
            y = road_end

        for index in range(lots_per_side):

            x = index * lot_width

            lots.append({
                "id": len(lots) + 1,
                "type": "residential",
                "side": side,
                "x": float(x),
                "y": float(y),
                "width": float(lot_width),
                "depth": float(lot_depth),
                "area_m2": float(lot_width * lot_depth),
                "coordinates": [
                    {"x": float(x), "y": float(y)},
                    {"x": float(x + lot_width), "y": float(y)},
                    {
                        "x": float(x + lot_width),
                        "y": float(y + lot_depth),
                    },
                    {"x": float(x), "y": float(y + lot_depth)},
                ],
            })

    residential_area = len(lots) * lot_width * lot_depth
    road_area = length * road_width

    remaining_area = (
        total_area - residential_area - road_area
    )

    return {
        "project_type": "residential_lotification",
        "layout_type": "central_road",
        "status": "preliminary",
        "terrain": {
            "length": float(length),
            "width": float(width),
            "area_m2": float(total_area),
        },
        "road": {
            "x": 0,
            "y": float(road_start),
            "length": float(length),
            "width": float(road_width),
            "area_m2": float(road_area),
        },
        "summary": {
            "total_lots": len(lots),
            "lots_per_side": lots_per_side,
            "lot_area_m2": float(lot_width * lot_depth),
            "residential_area_m2": float(residential_area),
            "road_area_m2": float(road_area),
            "remaining_area_m2": float(remaining_area),
            "residential_percentage": round(
                float(residential_area / total_area * 100), 2
            ),
        },
        "lots": lots,
        "regulatory_validation": False,
        "coordinate_system": "local_meters",
    }
