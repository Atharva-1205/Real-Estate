"""Match the viewer's initial closed-door state in memory for the comparison."""
import json
from pathlib import Path

import bpy


root = Path(__file__).resolve().parents[2]
plan = json.loads((root / 'public/plans/three-storey-house.json').read_text())
for pivot in bpy.context.scene.objects:
    if pivot.get('role') != 'doorPivot':
        continue
    doors = plan['floors'][pivot['floorIndex']]['doors']
    door = next(door for door in doors if door['id'] == pivot['doorId'])
    pivot.rotation_mode = 'XYZ'
    pivot.rotation_euler = (0, 0, pivot['baseAngle'])
    if door['kind'] == 'sliding':
        for child in pivot.children:
            if child.get('role') == 'doorPanel':
                child.location.x = (door['width'] - .07) / 2
bpy.context.view_layer.update()
bpy.context.scene.cycles.use_adaptive_sampling = True
bpy.context.scene.cycles.adaptive_min_samples = 4
bpy.context.scene.cycles.adaptive_threshold = .075
