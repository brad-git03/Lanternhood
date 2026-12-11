# The Last Lantern · Shop

Open **Shop** from the game HUD. The catalog starts on Class. Each category or filter selects its first item when the previous selection is outside the current results. The grid scrolls independently from the purchase controls. The shop uses the game's Pixelify Sans, nearest-neighbor item art, 2 px beveled frames, and warm wood and parchment colors.

## Desktop · greater than 900 px

```text
+---------------------------------------------------------------------+
| [shop] Shop                                                     [X] |
+---------------+-------------------------------+---------------------+
| [icon] Class  | Equipments           20 offers |                     |
| [icon] Equip. | +--------+ +--------+ +------+ |     [item art]      |
|   All         | | [art]  | | [art]  | | [art]| |                     |
|   Weapons     | | Name   | | Name   | | Name | | Copper Sword        |
|   Armor       | | 14 x2  | | 32 x0  | | 18x0 | | [ +4 DMG ]          |
|   Helms       | +--------+ +--------+ +------+ | [−][2][+] [Buy 28]  |
|   Boots       | +--------+ +--------+ +------+ |                     |
|   Ammo        | | [art]  | | [art]  | | [art]| +---------------------+
|   Accessories | | Name   | | Name   | | Name | | Active Manuals      |
| [icon] Mats.  | | 16 x0  | | 24 x0  | | 12x0 | | [EXP 12:34]         |
| [icon] Bonus  | +--------+ +--------+ +------+ | [Drop 05:20]        |
+---------------+                               |                     |
| [coin]    480 |                               |                     |
| Party 12 / 15 |                               |                     |
+---------------+-------------------------------+---------------------+
```

The rail uses up to 220 px and the inspector up to 300 px. The grid uses 140 px minimum columns. The rail's status card and the inspector's manual strip stay visible while their panes scroll.

## Tablet · 721–900 px

```text
+----------------------------------------------------------------+
| Shop                            [coin 480] [party 12/15]  [X] |
| [Class]     [Equipments]     [Materials]     [Bonus]           |
| [All] [Weapons] [Armor] [Helms] [Boots] [Ammo] [Accessories] > |
+-------------------------------------------+--------------------+
| Weapons                          6 offers |     [item art]     |
| +----------+ +----------+ +----------+    | Copper Sword       |
| | [art]    | | [art]    | | [art]    |    | [ +4 DMG ]         |
| | Name     | | Name     | | Name     |    | [−][2][+] [Buy 28] |
| | 14   x2  | | 26   x0  | | 44   x0  |    +--------------------+
| +----------+ +----------+ +----------+    | Active Manuals     |
|                                           | [EXP 12:34]        |
+-------------------------------------------+--------------------+
```

## Mobile portrait · up to 720 px, shown at 375 px

```text
+------------------------------------+
| Shop      [coin 480] [12/15]    [X] |
| [Class][Equipments][Materials]   > |
| [All] [Weapons] [Armor] [Helms]   > |
+------------------------------------+
| Weapons                   6 offers |
| +---------+ +---------+ +---------+|
| |  [art]  | |  [art]  | |  [art]  ||
| |  Sword  | |  Staff  | |  Bow    ||
| | 14   x2 | | 26   x0 | | 24   x0 ||
| +---------+ +---------+ +---------+|
|               [scroll]             |
+------------------------------------+
| [art] Copper Sword             [i] |
| [−] 2 [+]             [Buy coin 28]|
+------------------------------------+
          [i] opens a bottom sheet
+------------------------------------+
| Item Details                   [X] |
|             [item art]             |
| Copper Sword             [+4 DMG]  |
| [−] 2 [+]             [Buy coin 28]|
| Active Manuals   [EXP 12:34]       |
+------------------------------------+
```

The 110 px minimum card tracks fit three columns at 375 px without side insets and two where safe-area padding or available width requires it. Category strips scroll horizontally. Only Equipments and Materials show filters. The purchase bar stays below the scrolling grid, and buttons have 44 px minimum touch targets.

## Mobile landscape · at least 640 px wide and at most 500 px tall

```text
+------------------------------------------------------------+
| Shop                           [coin 480] [12/15]      [X] |
+-----------+-------------------------------+----------------+
| Class     | [art]     [art]     [art]     |   [item art]   |
| Equip.    | Name      Name      Name      | Copper Sword   |
| Materials | 14 x2     26 x0     24 x0     | [+4 DMG]       |
| Bonus     |                               | [−] 2 [+] Buy  |
|  Filters  |                               | Active Manuals |
+-----------+-------------------------------+----------------+
```

The compact rail restores space above the grid. The frame respects all four safe-area insets. The gameplay HUD uses a lower-right manual timer widget with icon-and-time pills at 540 px and below.

## Purchase and save behavior

- Class has five one-time recruit offers. The existing roster is included in the 15-troop cap. Older hires remain owned, and a prior hire of a listed class uses its stock.
- Equipment and materials have unlimited stock and a quantity picker. Herb purchases go into the brewing goods balance. Other items go into the existing bag.
- Manual tiers grant +25% for 15 minutes, +50% for 30 minutes, or +100% for 30 minutes. EXP and Drop can coexist. A matching tier adds time. Changing tier requires confirmation and starts the new duration.
- The confirmation shows item, quantity, cost, and projected balance. The save queue rechecks the transaction. The error dialog covers funds, party capacity, stock, and save failures. The wallet, inventory, and purchase sound update after a successful save.
- Timers advance in the wilds and during active combat, including in the Crypt, and pause in town, while hidden, or while a modal menu is open. Combat that continues behind menus uses normal reward rates. Remaining time is checkpointed every five seconds and when leaving active play. EXP boosts field and Crypt combat XP. Drop boosts eligible field loot and card rolls and the boss-raid loot-table rolls, with chances capped at 100%.

Catalog prices are starting balance values. Catalog entries live in [shopCatalog.ts](src/sim/shopCatalog.ts), dialog markup and controls in [shop.ts](src/ui/shop.ts), and layout in [shop.css](src/ui/shop.css).
