"""Art cues for the Lanternhood expansion. Combat owns target selection and damage."""

# Clip family, then separately rendered layers in their playback order.
# Each effect is (name, motif, attachment, frame size, lifetime in ms).
CLASSES = {
    'druid': {
        'palette': ('#33553a', '#80ba55', '#d6e9ac', '#fff4da', '#ce8ead'),
        'skills': {
            'nature-bolt': ('attack', [('nature-bolt', 'leaf-orb', 'projectile', (40,24), 0), ('nature-bolt-impact', 'leaves', 'target-chest', (48,40), 360)]),
            'rejuvenation': ('cast', [('rejuvenation-stream', 'trail', 'projectile', (60,28), 0), ('rejuvenation-flower', 'flower', 'target-ground', (64,48), 6000)]),
            'entangling-roots': ('ground', [('roots-pulse', 'pulse', 'projectile', (44,24), 0), ('entangling-roots', 'roots', 'target-ground', (88,64), 1500)]),
            'bloom': ('lift', [('bloom-seed', 'seed', 'projectile', (36,24), 0), ('bloom', 'flower', 'target-ground', (192,128), 780)]),
            'barkskin': ('cast', [('barkskin', 'bark', 'target-chest', (60,64), 5000), ('barkskin-chip', 'leaves', 'target-chest', (48,36), 320)]),
            'natures-blessing': ('lift', [('natures-blessing', 'leaf-orbit', 'caster-ground', (80,68), 8000)]),
            'flourishing-life': (None, [('growth-leaf', 'leaf-orb', 'equipment', (28,24), 0), ('growth-consume', 'leaves', 'target-ground', (60,44), 420)]),
            'natural-recovery': (None, [('natural-recovery', 'droplets', 'projectile', (36,24), 0)]),
            'garden-of-eden': ('ground', [('garden-of-eden', 'garden', 'target-ground', (320,192), 8000), ('garden-heal-tick', 'leaves', 'target-ground', (64,52), 460)]),
            'petal-drift': ('retreat', [('petal-drift', 'petal-drift', 'caster-ground', (96,52), 400)]),
        },
    },
    'necromancer': {
        'palette': ('#382450', '#7953a2', '#b58ce0', '#ece5ff', '#d2c8b4'),
        'skills': {
            'soul-bolt': ('attack', [('soul-bolt', 'soul', 'projectile', (48,26), 0), ('soul-bolt-impact', 'burst', 'target-chest', (56,48), 380)]),
            'raise-skeleton': ('lift', [('raise-skeleton', 'summon', 'target-ground', (80,72), 600)]),
            'corpse-explosion': ('cast', [('corpse-explosion', 'skull', 'target-ground', (192,134), 620)]),
            'soul-curse': ('cast', [('soul-curse-stream', 'trail', 'projectile', (56,24), 0), ('soul-curse', 'curse', 'target-chest', (54,58), 5000)]),
            'bone-prison': ('ground', [('bone-prison', 'bone-cage', 'target-ground', (86,80), 2000)]),
            'undead-empowerment': ('lift', [('undead-empowerment-stream', 'soul-stream', 'projectile', (48,26), 0), ('undead-empowerment', 'flames', 'summon-ground', (60,64), 6000)]),
            'soul-collector': (None, [('soul-collector', 'soul-wisp', 'projectile', (36,24), 0), ('soul-fragments', 'soul-orbit', 'equipment', (56,48), 0)]),
            'deaths-servant': (None, [('deaths-servant', 'soul-wisp', 'projectile', (40,28), 0)]),
            'army-of-the-dead': ('lift', [('army-of-the-dead', 'rune', 'target-ground', (192,108), 800), ('army-skeleton-rise', 'summon', 'summon-ground', (80,72), 650), ('army-skeleton-expire', 'burst', 'summon-ground', (56,48), 400)]),
            'spectral-passage': ('retreat', [('spectral-passage', 'spectral-drift', 'caster-ground', (96,52), 400)]),
        },
    },
    'cryomancer': {
        'palette': ('#2d557d', '#579ece', '#a2dcf5', '#ecfcff', '#e4e9f0'),
        'skills': {
            'ice-shard': ('attack', [('ice-shard', 'shard', 'projectile', (46,22), 0), ('ice-shard-impact', 'ice-burst', 'target-chest', (56,46), 380)]),
            'frost-lance': ('cast', [('frost-lance-charge', 'crystal-orbit', 'equipment', (48,44), 360), ('frost-lance', 'lance', 'projectile', (86,28), 0), ('frost-lance-impact', 'ice-burst', 'target-chest', (64,52), 420)]),
            'frozen-ground': ('ground', [('frozen-ground-pulse', 'pulse', 'projectile', (44,24), 0), ('frozen-ground', 'frost-field', 'target-ground', (192,112), 5000)]),
            'ice-prison': ('lift', [('ice-prison', 'ice-cage', 'target-ground', (68,72), 1500), ('ice-prison-break', 'ice-burst', 'target-chest', (68,54), 420)]),
            'glacial-burst': ('cast', [('glacial-crystal', 'fracturing-crystal', 'target-chest', (54,52), 300), ('glacial-burst', 'ice-burst', 'target-ground', (138,88), 580)]),
            'frozen-heart': ('lift', [('frozen-heart', 'crystal-orbit', 'caster-ground', (72,72), 8000)]),
            'permafrost': (None, [('chill-stack', 'crystal', 'target-ground', (36,28), 5000), ('frostbitten', 'snowflake', 'target-head', (44,42), 400)]),
            'cold-efficiency': (None, [('cold-efficiency', 'crystal', 'projectile', (34,24), 0)]),
            'absolute-zero': ('lift', [('absolute-zero', 'blizzard', 'target-ground', (320,192), 8000), ('absolute-zero-tick', 'ice-burst', 'target-ground', (72,54), 360)]),
            'frost-slide': ('retreat', [('frost-slide', 'frost-slide', 'caster-ground', (96,52), 400)]),
        },
    },
}

TICKS = {'rejuvenation': 1000, 'garden-of-eden': 1000, 'frozen-ground': 1000, 'absolute-zero': 1000}
FOOTPRINTS = {'bloom': [3,3], 'corpse-explosion': [3,3], 'army-of-the-dead': [3,3],
              'frozen-ground': [3,3], 'garden-of-eden': [5,5], 'absolute-zero': [5,5]}

EFFECT_CUES = {
    'barkskin-chip':'buff-hit', 'growth-leaf':'stack-gained','growth-consume':'stack-consumed',
    'natural-recovery':'resource-restored','garden-heal-tick':'field-tick',
    'raise-skeleton':'release','soul-fragments':'stack-gained','soul-collector':'enemy-death',
    'deaths-servant':'normal-summon-death-or-expiry','army-skeleton-rise':'summon-spawn',
    'army-skeleton-expire':'summon-expiry','frost-lance-charge':'windup',
    'ice-prison-break':'status-expiry','glacial-crystal':'windup',
    'chill-stack':'stack-gained','frostbitten':'max-stacks','cold-efficiency':'resource-restored',
    'absolute-zero-tick':'field-tick',
}
