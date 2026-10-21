# The script functions

The three tables of notes/scripts.md, matched slot for slot with OpenDUNE's (the empty slots fall in the same places:
units $15 $2b $34 $35 $39 $3f, structures 1 $c $10-$14 $18, team $e), so OpenDUNE's names are used. Each function is
called with the script engine and returns a word. Arguments are read off the script stack: peek n is stack[sp + n]
(peek 0 the last pushed). "Reads" lists the peeks the scan found in the routine's usual form (lower bound); "Calls"
the routines it calls (jump stubs followed), named where proven (records.md) or with "?" where likely. Shared
routines: $211bc Delay, $211e0 DelayRandom, $21160 DisplayText (units and structures), $2125c and the other
"General" ones in $212xx-$216xx. Current objects: units $43db4/$43db8, structures $3cde0/$3cde4, teams $40d9c.

The one-line summaries are OpenDUNE's meaning of each slot; read in this binary so far: Unit_GetInfo (all 20 cases,
records.md), SetAction, SetActionDefault, SetDestinationDirect, Delay, DelayRandom, DisplayText. The rest are to be
confirmed as each is translated (the Amiga version is v1.0, older than the PC code OpenDUNE follows).

## Units ($43cb4)

| # | Address | Function | Reads | Calls |
|---|---|---|---|---|
| $00 | $2c13e | Script_Unit_GetInfo: returns one of 20 facts about the current unit (records.md lists the cases) | 0 | fc44, 27d0c Tools_Index_IsValid, 2ff4a Unit_GetHouseID, 2fcc4 Unit_FindClosestRefinery?, 27dc2 Tools_Index_Encode |
| $01 | $2c054 | Script_Unit_SetAction: sets the unit's action (peek 0); a player harvester already returning keeps its next action | 0 | 2a784 Unit_SetAction |
| $02 | $21160 | Script_General_DisplayText: the script's TEXT string peek 0, formatted with peeks 1-3, on the message line | 0, 1, 2, 3 | 39264 sprintf?, 235bc GUI_DisplayText? |
| $03 | $212bc | Script_General_GetDistanceToTile: distance from the object to the encoded tile peek 0 | 0 | 27d0c Tools_Index_IsValid, 27eea Tools_Index_GetTile, 21836 Tile_GetDistance? |
| $04 | $2c698 | Script_Unit_StartAnimation: starts the unit's ground/turret animation from the landscape it stands on | - | 26d30, 10aac Map_GetLandscapeType?, 2ff4a Unit_GetHouseID, 26c74 |
| $05 | $2befc | Script_Unit_SetDestination: sets the move target (encoded peek 0), its structure if one | 0 | 27d0c Tools_Index_IsValid, 27fc0 Tools_Index_GetStructure, 1e940, 2eb0a Unit_SetDestination? |
| $06 | $2bea6 | Script_Unit_GetOrientation: direction from the unit to the encoded target peek 0 | 0 | 27d0c Tools_Index_IsValid, 27eea Tools_Index_GetTile, 2185c Tile_GetDirection? |
| $07 | $2bdc2 | Script_Unit_SetOrientation: turns the unit to orientation peek 0 | 0 | 2edce Unit_SetOrientation |
| $08 | $2b928 | Script_Unit_Fire: fires at targetAttack when in range (bullets, rockets, sonic, the deviator) | - | 27d0c Tools_Index_IsValid, 27dc2 Tools_Index_Encode, 2ea18 Unit_CreateBullet?, 27e2c Tools_Index_GetPackedTile, 11248, 27eea Tools_Index_GetTile, 2802e Tools_Index_GetDistance?, 2185c Tile_GetDirection?, 27f94 Tools_Index_GetUnit, 104de Unit_UpdateMap, 30076, 2693e Unit_Remove?, 2dfee Unit_Free/Die helper?, 1ca08 Map_MakeExplosion?, 214e Voice_Play?, 2a784 Unit_SetAction, 2ff4a Unit_GetHouseID, 2f350, 2e91c Unit_Deviation_Decrease, 1d6f8, 33bc4 Tools_Random_256 |
| $09 | $2ceac | Script_Unit_MCVDeploy: unfolds the MCV into a construction yard (message if it cannot) | - | 104de Unit_UpdateMap, 2ff4a Unit_GetHouseID, 1ea80, 21efc String_Get_ByIndex?, 235bc GUI_DisplayText?, 2dfee Unit_Free/Die helper? |
| $0a | $2c0a8 | Script_Unit_SetActionDefault: sets the type's default action (actionsPlayer[3]) | - | 2a784 Unit_SetAction |
| $0b | $2d042 | Script_Unit_Blink: makes the unit blink (blinkCounter) | - | - |
| $0c | $2c392 | Script_Unit_CalculateRoute: plans the route to the encoded destination peek 0 (the pathfinder) | 0 | 27d0c Tools_Index_IsValid, 27e2c Tools_Index_GetPackedTile, 257ca, 2173c Tile_GetDistanceRoundedUp?, 2edce Unit_SetOrientation, 2e608 |
| $0d | $215c4 | Script_General_IsEnemy: whether the encoded object peek 0 is an enemy of the current object | 0 | 27d0c Tools_Index_IsValid, 27f94 Tools_Index_GetUnit, 2ff4a Unit_GetHouseID, 27fc0 Tools_Index_GetStructure |
| $0e | $2b842 | Script_Unit_ExplosionSingle: one explosion of type peek 0 at the unit | 0 | 27dc2 Tools_Index_Encode, 1ca08 Map_MakeExplosion? |
| $0f | $2b788 | Script_Unit_Die: the unit dies (credits, counters, the destroyed message, wreck) | - | 2dfee Unit_Free/Die helper?, 2693e Unit_Remove?, 1ca08 Map_MakeExplosion? |
| $10 | $211bc | Script_General_Delay: delay = peek 0 / 5 (the script timer ticks) | 0 | - |
| $11 | $2157c | Script_General_IsFriendly: whether the encoded object peek 0 is friendly | 0 | 27fec Tools_Index_GetObject, 215c4 |
| $12 | $2b898 | Script_Unit_ExplosionMultiple: several explosions around the unit (count peek 0) | 0 | 32dd4 Tools_RandomLCG_Range?, 1ca08 Map_MakeExplosion?, 21982 Tile_UnpackTile? |
| $13 | $2b588 | Script_Unit_SetSprite: sets the unit's sprite offset (peek 0) | 0 | 104de Unit_UpdateMap |
| $14 | $2ae66 | Script_Unit_TransportDeliver: a carryall or frigate drops what it carries | - | 27fc0 Tools_Index_GetStructure, 104de Unit_UpdateMap, 1fc16 Structure_SetAnimation?, 1e97a, 224f6 Unit_Get_ByIndex, 2f9bc, 25aea, 2f736 Unit_EnterStructure?, 2edce Unit_SetOrientation, 2ef54 Unit_SetSpeed?, 266ec Unit_Create?, 2693e Unit_Remove? |
| $15 | $2adc8 | Script_General_NoOperation | - | - |
| $16 | $2b5be | Script_Unit_MoveToTarget: moves towards targetMove (speed, orientation) | - | 27eea Tools_Index_GetTile, 21836 Tile_GetDistance?, 2ef54 Unit_SetSpeed?, 104de Unit_UpdateMap, 2185c Tile_GetDirection?, 2edce Unit_SetOrientation, 1d6f8, fc0c helper (multiply/scale)? |
| $17 | $2122a | Script_General_RandomRange: random value between peek 0 and peek 1 | 0, 1 | 32dd4 Tools_RandomLCG_Range? |
| $18 | $21666 | Script_General_FindIdle: finds an idle structure of type peek 0 (encoded) for the house | 0 | 27fc0 Tools_Index_GetStructure, 228d6 Structure_Find, 27dc2 Tools_Index_Encode, 2290a Structure_FindNext, 21836 Tile_GetDistance?, fad0, 33bc4 Tools_Random_256 |
| $19 | $2c0c8 | Script_Unit_SetDestinationDirect: sets currentDestination straight to the encoded tile peek 0 and faces it | 0 | 27d0c Tools_Index_IsValid, 27eea Tools_Index_GetTile, 2185c Tile_GetDirection?, 2edce Unit_SetOrientation |
| $1a | $2b4ca | Script_Unit_Stop: stops the unit (speed 0, map update) | - | 2ef54 Unit_SetSpeed?, 104de Unit_UpdateMap |
| $1b | $2b4f0 | Script_Unit_SetSpeed: sets the unit's speed (peek 0, scaled to game speed) | 0 | fc0c helper (multiply/scale)?, 1d6f8, 2ef54 Unit_SetSpeed? |
| $1c | $2ae3e | Script_Unit_FindBestTarget: the best target for the unit (mode peek 0), encoded | 0 | 2fe3e Unit_FindBestTargetEncoded? |
| $1d | $2add2 | Script_Unit_GetTargetPriority: the priority of the encoded target peek 0 | 0 | 27f94 Tools_Index_GetUnit, 2e066, 27fc0 Tools_Index_GetStructure, 2078a |
| $1e | $2c52e | Script_Unit_MoveToStructure: moves into the structure peek 0 (refinery, repair, factory) when allowed | 0 | 27dc2 Tools_Index_Encode, 2fdda, 27fc0 Tools_Index_GetStructure, 1e940, 1e83c, 1e964, 2ff4a Unit_GetHouseID, 228d6 Structure_Find, 2290a Structure_FindNext |
| $1f | $2c67e | Script_Unit_IsInTransport: whether the unit is being carried | - | - |
| $20 | $2c642 | Script_Unit_GetAmount: the unit's amount (spice load, or its carried unit) | - | 224f6 Unit_Get_ByIndex |
| $21 | $2c7cc | Script_Unit_RandomSoldier: with chance peek 0 a soldier jumps out of the dying unit | 0 | 33bc4 Tools_Random_256, 21982 Tile_UnpackTile?, 2d988, 2a784 Unit_SetAction, 266ec Unit_Create?, 2693e Unit_Remove? |
| $22 | $2b18a | Script_Unit_Pickup: a carryall picks up its target unit (or a harvester at a refinery) | - | 27fc0 Tools_Index_GetStructure, 1e97a, 224f6 Unit_Get_ByIndex, 1fc16 Structure_SetAnimation?, 27dc2 Tools_Index_Encode, 2ff4a Unit_GetHouseID, 10c80 Map_SearchSpice?, 104de Unit_UpdateMap, 27f94 Tools_Index_GetUnit, 228d6 Structure_Find, 2182a Tile_GetDistancePacked?, 2290a Structure_FindNext, 2dec0, 2f85a, 1e83c, 1e964 |
| $23 | $2c8d2 | Script_Unit_CallUnitByType: calls a unit of type peek 0 (a carryall) to the current unit | 0 | 1e940, 1e964, 27dc2 Tools_Index_Encode, 2ff4a Unit_GetHouseID, 2f906 Unit_CallUnitByType?, 1e83c |
| $24 | $2c9a2 | Script_Unit_Unknown2552: (OpenDUNE name) carryall link check | - | 27f94 Tools_Index_GetUnit, 1e97a |
| $25 | $2c9e8 | Script_Unit_FindStructure: finds a structure of type peek 0 of the house, encoded | 0 | 2ff4a Unit_GetHouseID, 228d6 Structure_Find, 27dc2 Tools_Index_Encode, 2290a Structure_FindNext |
| $26 | $214f0 | Script_General_VoicePlay: plays voice peek 0 | 0 | 214e Voice_Play? |
| $27 | $2ca54 | Script_Unit_DisplayDestroyedText: the "<house> unit destroyed" message | - | 21efc String_Get_ByIndex?, 2ff4a Unit_GetHouseID, 39264 sprintf?, 235bc GUI_DisplayText? |
| $28 | $2cb12 | Script_Unit_RemoveFog: removes fog around the unit | - | 2f8b4 Unit_RemoveFog? |
| $29 | $21514 | Script_General_SearchSpice: the nearest spice to the object, encoded | - | 10c80 Map_SearchSpice?, 27dc2 Tools_Index_Encode |
| $2a | $2cb26 | Script_Unit_Harvest: harvests spice on the tile (amount up, spice down) | - | 10aac Map_GetLandscapeType?, 33bc4 Tools_Random_256, 104de Unit_UpdateMap, 10e02 Map_ChangeSpiceAmount? |
| $2b | $2adc8 | Script_General_NoOperation | - | - |
| $2c | $214be | Script_General_GetLinkedUnitType: the type of the linked unit | - | 224f6 Unit_Get_ByIndex |
| $2d | $2147c | Script_General_GetIndexType: the type of the encoded index peek 0 (unit, structure, tile) | 0 | 27d0c Tools_Index_IsValid |
| $2e | $2143a | Script_General_DecodeIndex: the index of the encoded peek 0 | 0 | 27d0c Tools_Index_IsValid, 27d8a Tools_Index_Decode |
| $2f | $2cbdc | Script_Unit_IsValidDestination: whether the encoded peek 0 is a valid destination | 0 | 27d8a Tools_Index_Decode, 25aea, 2fdda, 27eea Tools_Index_GetTile, 2ddaa, 22b1c Structure_Get_ByIndex, 2ff4a Unit_GetHouseID, 25560 |
| $30 | $2ccc2 | Script_Unit_GetRandomTile: a random tile near the unit (radius peek 0), encoded | 0 | 21982 Tile_UnpackTile?, 27dc2 Tools_Index_Encode |
| $31 | $2cd50 | Script_Unit_IdleAction: an idle animation or small turn | - | 32dd4 Tools_RandomLCG_Range?, 33bc4 Tools_Random_256, 104de Unit_UpdateMap, 2edce Unit_SetOrientation |
| $32 | $213ee | Script_General_UnitCount: how many units of the type peek 0 the house has | - | 221ce Unit_Find, 22202 Unit_FindNext |
| $33 | $2cde4 | Script_Unit_GoToClosestStructure: goes to the closest structure of type peek 0 (refinery, repair) | 0 | 2ff4a Unit_GetHouseID, 228d6 Structure_Find, 2182a Tile_GetDistancePacked?, 2290a Structure_FindNext, 2a784 Unit_SetAction, 27dc2 Tools_Index_Encode, 2eb0a Unit_SetDestination? |
| $34 | $2adc8 | Script_General_NoOperation | - | - |
| $35 | $2adc8 | Script_General_NoOperation | - | - |
| $36 | $2cf8a | Script_Unit_Sandworm_GetBestTarget: the sandworm's best target, encoded | - | 2e5a6 Unit_Sandworm_FindBestTarget?, 27dc2 Tools_Index_Encode |
| $37 | $2cfb8 | Script_Unit_Unknown2BD5: (OpenDUNE name) checks the unit's linked/carried state | - | 1e964, 27fec Tools_Index_GetObject, 27dc2 Tools_Index_Encode, 1e97a |
| $38 | $213b8 | Script_General_GetOrientation: the orientation of the encoded object peek 0 | 0 | 27f94 Tools_Index_GetUnit |
| $39 | $2adc8 | Script_General_NoOperation | - | - |
| $3a | $2bfa6 | Script_Unit_SetTarget: sets targetAttack to the encoded peek 0 and turns the turret to it | 0 | 27d0c Tools_Index_IsValid, 27eea Tools_Index_GetTile, 2185c Tile_GetDirection?, 2edce Unit_SetOrientation |
| $3b | $21356 | Script_General_Unknown0288: (OpenDUNE name) checks the encoded object peek 0 | 0 | 27fc0 Tools_Index_GetStructure, 27dc2 Tools_Index_Encode, 27fec Tools_Index_GetObject |
| $3c | $211e0 | Script_General_DelayRandom: delay = random * peek 0 / 256, / 5 | - | 33bc4 Tools_Random_256, fc0c helper (multiply/scale)? |
| $3d | $2bdfe | Script_Unit_Rotate: rotates (the turret) towards targetAttack | - | 27d0c Tools_Index_IsValid, 27eea Tools_Index_GetTile, 2185c Tile_GetDirection?, 2edce Unit_SetOrientation |
| $3e | $2130e | Script_General_GetDistanceToObject: distance to the encoded object peek 0 | 0 | 27d0c Tools_Index_IsValid, 2802e Tools_Index_GetDistance? |
| $3f | $2adc8 | Script_General_NoOperation | - | - |

## Structures ($40cd8)

| # | Address | Function | Reads | Calls |
|---|---|---|---|---|
| $00 | $211bc | Script_General_Delay | 0 | - |
| $01 | $2896c | Script_General_NoOperation | - | - |
| $02 | $28988 | Script_Structure_Unknown0A81: (OpenDUNE name) the linked unit leaves | - | 27dc2 Tools_Index_Encode, 1e964, 27f94 Tools_Index_GetUnit, 1e97a |
| $03 | $289e6 | Script_Structure_FindUnitByType: finds a unit of a type waiting for the structure (a carryall to deliver) | - | 209ca, 2fdda, 27dc2 Tools_Index_Encode, 2f906 Unit_CallUnitByType?, 1e8e2 |
| $04 | $28ae2 | Script_Structure_SetState: sets the structure's state (peek 0) | 0 | 1fc16 Structure_SetAnimation? |
| $05 | $21160 | Script_General_DisplayText | 0, 1, 2, 3 | 39264 sprintf?, 235bc GUI_DisplayText? |
| $06 | $2907a | Script_Structure_Unknown11B9: (OpenDUNE name) checks the encoded peek 0 | 0 | 27d0c Tools_Index_IsValid, 27f94 Tools_Index_GetUnit, 1e97a |
| $07 | $28b36 | Script_Structure_Unknown0C5A: (OpenDUNE name) the built unit comes out | - | 2fdda, 2f736 Unit_EnterStructure?, 1fc16 Structure_SetAnimation?, 1e97a, 461a Voice_Play / Sound_Output_Feedback?, 209ca, 2185c Tile_GetDirection?, 2edce Unit_SetOrientation, 22e18 |
| $08 | $28d38 | Script_Structure_FindTargetUnit: a turret's target within range peek 0 | 0 | 26c38 House_AreAllied?, 168a8, 21836 Tile_GetDistance?, 168b8, 27dc2 Tools_Index_Encode |
| $09 | $28e26 | Script_Structure_RotateTurret: turns the turret towards the encoded peek 0 | 0 | 27eea Tools_Index_GetTile, 2185c Tile_GetDirection?, 11996, 102b8 |
| $0a | $28ffe | Script_Structure_GetDirection: direction from the turret to the encoded peek 0 | 0 | 27d0c Tools_Index_IsValid, 27eea Tools_Index_GetTile, 2185c Tile_GetDirection?, 11996 |
| $0b | $290e4 | Script_Structure_Fire: a turret fires | - | 27eea Tools_Index_GetTile, 21836 Tile_GetDistance?, 1d6f8, 2f350, 27dc2 Tools_Index_Encode |
| $0c | $2896c | Script_General_NoOperation | - | - |
| $0d | $28976 | Script_Structure_GetState: the structure's state | - | - |
| $0e | $291e6 | Script_Structure_VoicePlay: plays voice peek 0 | 0 | 214e Voice_Play? |
| $0f | $2921e | Script_Structure_RemoveFogAroundTile: removes fog around the structure | - | 10b7e Tile_RemoveFogInRadius? |
| $10 | $2896c | Script_General_NoOperation | - | - |
| $11 | $2896c | Script_General_NoOperation | - | - |
| $12 | $2896c | Script_General_NoOperation | - | - |
| $13 | $2896c | Script_General_NoOperation | - | - |
| $14 | $2896c | Script_General_NoOperation | - | - |
| $15 | $29258 | Script_Structure_RefineSpice: a refinery turns the docked harvester's spice into credits | - | 224f6 Unit_Get_ByIndex, fc44, fc0c helper (multiply/scale)?, 33bc4 Tools_Random_256, 26c38 House_AreAllied?, 22cca House_Get_ByIndex, 1fc16 Structure_SetAnimation? |
| $16 | $293c0 | Script_Structure_Explode: explosions over the structure | - | 1ca08 Map_MakeExplosion? |
| $17 | $2946a | Script_Structure_Destroy: the structure is destroyed (soldiers come out, the message) | - | 1f904, 33bc4 Tools_Random_256, 2d988, fc0c helper (multiply/scale)?, 2a784 Unit_SetAction, 21982 Tile_UnpackTile?, 27dc2 Tools_Index_Encode, 266ec Unit_Create?, 2693e Unit_Remove?, 21efc String_Get_ByIndex?, 39264 sprintf?, 235bc GUI_DisplayText? |
| $18 | $2896c | Script_General_NoOperation | - | - |

## Teams ($40da0)

| # | Address | Function | Reads | Calls |
|---|---|---|---|---|
| $00 | $211bc | Script_General_Delay | 0 | - |
| $01 | $29faa | Script_Team_DisplayText | 0, 1, 2, 3 | 39264 sprintf?, 235bc GUI_DisplayText? |
| $02 | $2a01a | Script_Team_GetMembers: the team's member count | - | - |
| $03 | $2a050 | Script_Team_AddClosestUnit: adds the closest suitable unit of the house to the team | - | 26c38 House_AreAllied?, 168a8, 21836 Tile_GetDistance?, 227f4 Team_Get_ByIndex, 168b8, 2813a Unit_RemoveFromTeam, 28108 Unit_AddToTeam |
| $04 | $2a17a | Script_Team_GetAverageDistance: the members' average distance to the team position | - | 221ce Unit_Find, 22202 Unit_FindNext, 2182a Tile_GetDistancePacked?, 27e2c Tools_Index_GetPackedTile, 2173c Tile_GetDistanceRoundedUp? |
| $05 | $2a2a0 | Script_Team_Unknown0543: (OpenDUNE name) sends members to move/attack (mode peek 0) | 0 | 221ce Unit_Find, 27eea Tools_Index_GetTile, 2182a Tile_GetDistancePacked?, 2a784 Unit_SetAction, 21982 Tile_UnpackTile?, 27dc2 Tools_Index_Encode, 2eb0a Unit_SetDestination?, 22202 Unit_FindNext |
| $06 | $2a3f2 | Script_Team_FindBestTarget: the team's best target | - | 221ce Unit_Find, 2fe3e Unit_FindBestTargetEncoded?, 27e2c Tools_Index_GetPackedTile, 11e2e, 22202 Unit_FindNext |
| $07 | $2a4b0 | Script_Team_Unknown0788: (OpenDUNE name) members attack the team target | - | 27eea Tools_Index_GetTile, 27dc2 Tools_Index_Encode, 221ce Unit_Find, 2a784 Unit_SetAction, 2eb0a Unit_SetDestination?, 21836 Tile_GetDistance?, 2185c Tile_GetDirection?, 32dd4 Tools_RandomLCG_Range?, 21896 Tile_MoveByRandom?, 11248, 2ea18 Unit_CreateBullet?, 22202 Unit_FindNext |
| $08 | $2a6b4 | Script_Team_Load: loads the team script of action peek 0 | 0 | 276d8 Script_Reset, 277b8 Script_Load |
| $09 | $2a714 | Script_Team_Load2: reloads the team script of its starting action | - | 276d8 Script_Reset, 277b8 Script_Load |
| $0a | $211e0 | Script_General_DelayRandom | - | 33bc4 Tools_Random_256, fc0c helper (multiply/scale)? |
| $0b | $2125c | Script_General_DisplayModalMessage: a modal message (text peek 0) | 0 | 22f1a, 22e18 |
| $0c | $2a02c | Script_Team_GetVariable6: (OpenDUNE name) the team's member limit | - | - |
| $0d | $2a03e | Script_Team_GetTarget: the team's target | - | - |
| $0e | $29fa0 | Script_General_NoOperation | - | - |

## Suggested translation order

1. The index tools ($27d0c-$2802e: encode, decode, validity, tile, object lookups) and the tile maths ($21700-$21990:
   distance, direction, packing, random moves): every function needs them.
2. The general functions ($211bc Delay, $211e0 DelayRandom, $2122a RandomRange, $212bc GetDistanceToTile, $2130e,
   $21356, $213b8, $213ee UnitCount, $2143a, $2147c, $214be, $215c4 IsEnemy, $2157c IsFriendly, $21514 SearchSpice,
   $21666 FindIdle) and Unit_GetInfo: small, and they make the scripts' decisions.
3. Unit state: Unit_SetAction ($2a784, which loads the action's script entry), SetOrientation/Rotate ($2edce,
   $2ee5c), SetSpeed, SetDestination, Unit_UpdateMap ($104de), then Unit_MovementTick ($2f000) and the route
   (CalculateRoute $2c392 with $257ca/$2e608: the pathfinder), so units move exactly.
4. Combat: FindBestTarget/GetTargetPriority, SetTarget, Fire ($2b928 with $2ea18 bullets), explosions, Die.
5. Harvesting and transport: SearchSpice, Harvest, MoveToStructure, GoToClosestStructure, the refinery's
   RefineSpice, carryall Pickup/TransportDeliver/CallUnitByType.
6. Structures: the structure loop (build, repair, upgrade, degrade), SetState/GetState, turrets
   (FindTargetUnit, RotateTurret, Fire), Destroy/Explode.
7. Teams (the AI): Team_Load, AddClosestUnit, FindBestTarget, the attack functions; then the house AI in the
   structure loop (rebuild list, AI repairs).
