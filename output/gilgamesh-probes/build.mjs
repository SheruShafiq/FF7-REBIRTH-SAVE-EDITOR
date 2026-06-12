// scripts/buildGilgameshProbes2026.entry.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// src/domain/rebirth/gilgameshPhaseData.ts
var GILGAMESH_PATCH_POINTS = [
  { offset: 281059, mask: 15, values: [0, 13, 13, 13, 15, 15, 15] },
  { offset: 281060, mask: 60, values: [0, 0, 4, 20, 28, 28, 60] },
  { offset: 281129, mask: 1, values: [0, 0, 0, 0, 0, 0, 1] },
  { offset: 281153, mask: 224, values: [29, 29, 29, 29, 29, 29, 253] },
  { offset: 281275, mask: 4, values: [243, 243, 243, 243, 247, 247, 247] },
  { offset: 281981, mask: 1, values: [214, 214, 214, 214, 214, 214, 215] },
  { offset: 282401, mask: 240, values: [0, 0, 16, 80, 112, 240, 240] },
  { offset: 282402, mask: 15, values: [0, 0, 1, 5, 7, 7, 15] },
  { offset: 282404, mask: 15, values: [0, 0, 1, 5, 7, 15, 15] },
  { offset: 282531, mask: 1, values: [8, 9, 9, 9, 9, 9, 9] },
  { offset: 282542, mask: 128, values: [32, 160, 160, 160, 160, 160, 160] },
  { offset: 282543, mask: 3, values: [248, 248, 248, 250, 251, 251, 251] },
  { offset: 282562, mask: 52, values: [4, 16, 16, 16, 16, 32, 0] },
  { offset: 282586, mask: 192, values: [63, 63, 255, 255, 255, 255, 255] },
  { offset: 282587, mask: 255, values: [0, 0, 128, 140, 191, 191, 255] },
  { offset: 282588, mask: 3, values: [4, 4, 4, 5, 7, 7, 7] },
  { offset: 282589, mask: 60, values: [0, 0, 0, 0, 0, 0, 60] },
  { offset: 282596, mask: 32, values: [222, 222, 222, 222, 222, 222, 254] },
  { offset: 284518, mask: 4, values: [0, 0, 4, 4, 4, 4, 4] },
  { offset: 284526, mask: 1, values: [0, 0, 1, 1, 1, 1, 1] },
  { offset: 284548, mask: 3, values: [1, 1, 1, 1, 2, 2, 2] },
  { offset: 284864, mask: 1, values: [35, 35, 35, 35, 35, 35, 34] },
  { offset: 284868, mask: 1, values: [2, 2, 2, 2, 2, 2, 3] },
  { offset: 284998, mask: 4, values: [0, 0, 4, 4, 4, 4, 4] },
  { offset: 285006, mask: 1, values: [0, 0, 1, 1, 1, 1, 1] },
  { offset: 285366, mask: 4, values: [0, 0, 0, 4, 4, 4, 4] },
  { offset: 285374, mask: 1, values: [0, 0, 0, 1, 1, 1, 1] },
  { offset: 285742, mask: 1, values: [0, 0, 0, 1, 1, 1, 1] },
  { offset: 286884, mask: 3, values: [1, 1, 1, 1, 2, 2, 2] },
  { offset: 286894, mask: 1, values: [0, 0, 0, 0, 1, 1, 1] },
  { offset: 288356, mask: 3, values: [1, 1, 2, 2, 2, 2, 2] },
  { offset: 288630, mask: 4, values: [0, 0, 0, 0, 0, 0, 4] },
  { offset: 288638, mask: 1, values: [0, 0, 0, 0, 0, 0, 1] },
  { offset: 289568, mask: 1, values: [34, 34, 34, 34, 34, 34, 35] },
  { offset: 290900, mask: 3, values: [1, 1, 1, 2, 2, 2, 2] },
  { offset: 290910, mask: 1, values: [0, 0, 0, 1, 1, 1, 1] },
  { offset: 294774, mask: 4, values: [0, 0, 0, 0, 4, 4, 4] },
  { offset: 294782, mask: 1, values: [0, 0, 0, 0, 1, 1, 1] },
  { offset: 295108, mask: 3, values: [5, 5, 5, 6, 6, 6, 6] },
  { offset: 295588, mask: 1, values: [2, 2, 3, 3, 3, 3, 3] },
  { offset: 301628, mask: 2, values: [0, 0, 0, 0, 0, 0, 2] },
  { offset: 925572, mask: 255, values: [51, 41, 98, 129, 99, 52, 52] },
  { offset: 925573, mask: 255, values: [199, 245, 87, 35, 128, 30, 236] },
  { offset: 925574, mask: 255, values: [215, 246, 12, 141, 134, 201, 173] },
  { offset: 925575, mask: 3, values: [67, 67, 65, 65, 66, 66, 65] },
  { offset: 1107010, mask: 252, values: [211, 79, 79, 79, 79, 211, 43] },
  { offset: 1107011, mask: 121, values: [214, 151, 151, 151, 151, 214, 175] },
  { offset: 1173104, mask: 19, values: [0, 0, 0, 0, 0, 19, 19] },
  { offset: 1173105, mask: 248, values: [0, 0, 0, 0, 0, 248, 248] },
  { offset: 1173106, mask: 134, values: [0, 0, 0, 0, 0, 134, 134] },
  { offset: 1173107, mask: 185, values: [0, 0, 0, 0, 0, 185, 185] },
  { offset: 1173108, mask: 2, values: [0, 0, 0, 0, 0, 2, 2] },
  { offset: 6430082, mask: 252, values: [211, 79, 79, 79, 79, 211, 43] },
  { offset: 6430083, mask: 121, values: [214, 151, 151, 151, 151, 214, 175] },
  { offset: 6430096, mask: 3, values: [0, 3, 0, 0, 0, 0, 0] },
  { offset: 6431136, mask: 194, values: [0, 194, 0, 0, 0, 0, 0] },
  { offset: 6431137, mask: 78, values: [0, 78, 0, 0, 0, 0, 0] },
  { offset: 6431138, mask: 85, values: [0, 85, 0, 0, 0, 0, 0] },
  { offset: 6431139, mask: 43, values: [0, 43, 0, 0, 0, 0, 0] },
  { offset: 6431140, mask: 191, values: [0, 191, 0, 0, 0, 0, 0] },
  { offset: 6431141, mask: 14, values: [0, 14, 0, 0, 0, 0, 0] },
  { offset: 6431142, mask: 159, values: [0, 159, 0, 0, 0, 0, 0] },
  { offset: 6431143, mask: 1, values: [0, 1, 0, 0, 0, 0, 0] },
  { offset: 6431144, mask: 224, values: [0, 224, 0, 0, 0, 0, 0] },
  { offset: 6431145, mask: 65, values: [0, 65, 0, 0, 0, 0, 0] },
  { offset: 6431146, mask: 124, values: [0, 124, 0, 0, 0, 0, 0] },
  { offset: 6431147, mask: 2, values: [0, 2, 0, 0, 0, 0, 0] },
  { offset: 6454579, mask: 1, values: [1, 0, 0, 0, 1, 1, 1] },
  { offset: 6454580, mask: 127, values: [158, 173, 197, 220, 245, 250, 255] },
  { offset: 6454611, mask: 1, values: [1, 1, 1, 1, 0, 0, 1] },
  { offset: 6454633, mask: 64, values: [51, 51, 51, 51, 51, 51, 115] },
  { offset: 6454634, mask: 35, values: [134, 134, 134, 134, 134, 134, 165] },
  { offset: 6454643, mask: 1, values: [1, 0, 0, 1, 1, 1, 1] },
  { offset: 6454675, mask: 1, values: [1, 1, 1, 1, 0, 0, 1] },
  { offset: 6454697, mask: 64, values: [51, 51, 51, 51, 51, 51, 115] },
  { offset: 6454698, mask: 35, values: [134, 134, 134, 134, 134, 134, 165] },
  { offset: 6454707, mask: 1, values: [1, 0, 0, 0, 1, 1, 1] },
  { offset: 6454708, mask: 127, values: [158, 173, 197, 220, 245, 250, 255] },
  { offset: 6454739, mask: 1, values: [1, 1, 1, 1, 0, 0, 1] },
  { offset: 6454761, mask: 64, values: [51, 51, 51, 51, 51, 51, 115] },
  { offset: 6454762, mask: 35, values: [134, 134, 134, 134, 134, 134, 165] },
  { offset: 6454771, mask: 1, values: [1, 0, 1, 1, 1, 1, 1] },
  { offset: 6454803, mask: 1, values: [1, 1, 1, 1, 0, 0, 1] },
  { offset: 6454825, mask: 64, values: [51, 51, 51, 51, 51, 51, 115] },
  { offset: 6454826, mask: 35, values: [134, 134, 134, 134, 134, 134, 165] },
  { offset: 6454835, mask: 1, values: [1, 0, 1, 1, 1, 1, 1] },
  { offset: 6454867, mask: 1, values: [1, 1, 1, 1, 0, 0, 1] },
  { offset: 6454889, mask: 64, values: [51, 51, 51, 51, 51, 51, 115] },
  { offset: 6454890, mask: 35, values: [134, 134, 134, 134, 134, 134, 165] },
  { offset: 6454899, mask: 1, values: [1, 0, 0, 1, 1, 1, 1] },
  { offset: 6454931, mask: 1, values: [1, 1, 1, 1, 0, 0, 1] },
  { offset: 6454953, mask: 64, values: [51, 51, 51, 51, 51, 51, 115] },
  { offset: 6454954, mask: 35, values: [134, 134, 134, 134, 134, 134, 165] },
  { offset: 6454963, mask: 3, values: [2, 3, 3, 3, 1, 1, 1] },
  { offset: 6454964, mask: 11, values: [11, 0, 0, 0, 0, 0, 0] },
  { offset: 6454966, mask: 220, values: [220, 0, 0, 0, 0, 0, 0] },
  { offset: 6454967, mask: 66, values: [66, 0, 0, 0, 0, 0, 0] },
  { offset: 6454968, mask: 1, values: [16, 17, 17, 17, 17, 17, 17] },
  { offset: 6454976, mask: 224, values: [154, 122, 122, 122, 122, 122, 122] },
  { offset: 6454977, mask: 150, values: [223, 73, 73, 73, 73, 73, 73] },
  { offset: 6454978, mask: 3, values: [113, 114, 114, 114, 114, 114, 114] },
  { offset: 6454980, mask: 129, values: [46, 175, 175, 175, 175, 175, 175] },
  { offset: 6454981, mask: 168, values: [233, 65, 65, 65, 65, 65, 65] },
  { offset: 6454982, mask: 1, values: [10, 11, 11, 11, 11, 11, 11] },
  { offset: 6454984, mask: 17, values: [1, 16, 16, 16, 16, 16, 16] },
  { offset: 6454985, mask: 108, values: [64, 44, 44, 44, 44, 44, 44] },
  { offset: 6454986, mask: 249, values: [131, 122, 122, 122, 122, 122, 122] },
  { offset: 6458676, mask: 207, values: [204, 203, 202, 201, 200, 199, 0] },
  { offset: 6458677, mask: 255, values: [255, 255, 255, 255, 255, 255, 0] },
  { offset: 6458678, mask: 159, values: [159, 159, 159, 159, 159, 159, 0] },
  { offset: 6458679, mask: 65, values: [65, 65, 65, 65, 65, 65, 0] },
  { offset: 6458680, mask: 7, values: [16, 16, 16, 16, 16, 16, 23] },
  { offset: 6458688, mask: 224, values: [0, 0, 0, 0, 0, 0, 224] },
  { offset: 6458689, mask: 88, values: [146, 146, 146, 146, 146, 146, 202] },
  { offset: 6458690, mask: 5, values: [121, 121, 121, 121, 121, 121, 124] },
  { offset: 6458692, mask: 182, values: [160, 160, 160, 160, 160, 160, 22] },
  { offset: 6458693, mask: 141, values: [254, 254, 254, 254, 254, 254, 115] },
  { offset: 6458696, mask: 80, values: [0, 0, 0, 0, 0, 0, 80] },
  { offset: 6458698, mask: 41, values: [131, 131, 131, 131, 131, 131, 170] },
  { offset: 6458704, mask: 6, values: [4, 4, 4, 4, 2, 2, 2] },
  { offset: 6458708, mask: 12, values: [0, 0, 0, 0, 12, 12, 12] },
  { offset: 6458710, mask: 32, values: [0, 0, 0, 0, 32, 32, 32] },
  { offset: 6458711, mask: 195, values: [0, 0, 0, 0, 195, 195, 195] },
  { offset: 6458712, mask: 7, values: [23, 23, 23, 23, 16, 16, 22] },
  { offset: 6458720, mask: 182, values: [68, 68, 68, 68, 242, 242, 242] },
  { offset: 6458721, mask: 35, values: [178, 178, 178, 178, 145, 145, 145] },
  { offset: 6458722, mask: 8, values: [113, 113, 113, 113, 121, 121, 121] },
  { offset: 6458724, mask: 215, values: [124, 124, 124, 124, 171, 171, 171] },
  { offset: 6458725, mask: 21, values: [20, 20, 20, 20, 1, 1, 1] },
  { offset: 6458728, mask: 179, values: [232, 232, 232, 232, 91, 91, 91] },
  { offset: 6458729, mask: 89, values: [77, 77, 77, 77, 20, 20, 20] },
  { offset: 6458730, mask: 3, values: [128, 128, 128, 128, 131, 131, 131] },
  { offset: 6458736, mask: 7, values: [0, 0, 5, 5, 3, 3, 3] },
  { offset: 6458740, mask: 12, values: [0, 0, 0, 0, 12, 12, 12] },
  { offset: 6458742, mask: 32, values: [0, 0, 0, 0, 32, 32, 32] },
  { offset: 6458743, mask: 195, values: [0, 0, 0, 0, 195, 195, 195] },
  { offset: 6458744, mask: 23, values: [0, 0, 21, 23, 16, 16, 22] },
  { offset: 6458752, mask: 242, values: [0, 0, 0, 0, 242, 242, 242] },
  { offset: 6458753, mask: 153, values: [0, 0, 152, 152, 145, 145, 145] },
  { offset: 6458754, mask: 121, values: [0, 0, 105, 105, 121, 121, 121] },
  { offset: 6458755, mask: 72, values: [0, 0, 72, 72, 72, 72, 72] },
  { offset: 6458756, mask: 171, values: [0, 0, 0, 0, 171, 171, 171] },
  { offset: 6458757, mask: 129, values: [0, 0, 129, 129, 1, 1, 1] },
  { offset: 6458758, mask: 13, values: [0, 0, 13, 13, 13, 13, 13] },
  { offset: 6458759, mask: 201, values: [0, 0, 201, 201, 201, 201, 201] },
  { offset: 6458760, mask: 91, values: [0, 0, 0, 0, 91, 91, 91] },
  { offset: 6458761, mask: 116, values: [0, 0, 96, 96, 20, 20, 20] },
  { offset: 6458762, mask: 235, values: [0, 0, 234, 234, 131, 131, 131] },
  { offset: 6458763, mask: 71, values: [0, 0, 70, 70, 69, 69, 69] },
  { offset: 6458768, mask: 15, values: [0, 0, 11, 6, 4, 4, 4] },
  { offset: 6458776, mask: 23, values: [0, 0, 23, 17, 23, 23, 23] },
  { offset: 6458784, mask: 68, values: [0, 0, 0, 0, 68, 68, 68] },
  { offset: 6458785, mask: 186, values: [0, 0, 152, 152, 178, 178, 178] },
  { offset: 6458786, mask: 121, values: [0, 0, 105, 105, 113, 113, 113] },
  { offset: 6458787, mask: 72, values: [0, 0, 72, 72, 72, 72, 72] },
  { offset: 6458788, mask: 124, values: [0, 0, 0, 0, 124, 124, 124] },
  { offset: 6458789, mask: 191, values: [0, 0, 179, 154, 20, 20, 20] },
  { offset: 6458790, mask: 13, values: [0, 0, 13, 13, 13, 13, 13] },
  { offset: 6458791, mask: 201, values: [0, 0, 201, 201, 201, 201, 201] },
  { offset: 6458792, mask: 232, values: [0, 0, 0, 0, 232, 232, 232] },
  { offset: 6458793, mask: 109, values: [0, 0, 96, 96, 77, 77, 77] },
  { offset: 6458794, mask: 234, values: [0, 0, 234, 234, 128, 128, 128] },
  { offset: 6458795, mask: 71, values: [0, 0, 70, 70, 69, 69, 69] },
  { offset: 6458800, mask: 7, values: [0, 0, 0, 7, 5, 5, 5] },
  { offset: 6458808, mask: 23, values: [0, 0, 0, 21, 23, 23, 23] },
  { offset: 6458817, mask: 152, values: [0, 0, 0, 152, 152, 152, 152] },
  { offset: 6458818, mask: 105, values: [0, 0, 0, 105, 105, 105, 105] },
  { offset: 6458819, mask: 72, values: [0, 0, 0, 72, 72, 72, 72] },
  { offset: 6458821, mask: 135, values: [0, 0, 0, 134, 129, 129, 129] },
  { offset: 6458822, mask: 13, values: [0, 0, 0, 13, 13, 13, 13] },
  { offset: 6458823, mask: 201, values: [0, 0, 0, 201, 201, 201, 201] },
  { offset: 6458825, mask: 96, values: [0, 0, 0, 96, 96, 96, 96] },
  { offset: 6458826, mask: 234, values: [0, 0, 0, 234, 234, 234, 234] },
  { offset: 6458827, mask: 70, values: [0, 0, 0, 70, 70, 70, 70] },
  { offset: 6458832, mask: 15, values: [0, 0, 0, 9, 6, 6, 6] },
  { offset: 6458840, mask: 23, values: [0, 0, 0, 23, 17, 17, 17] },
  { offset: 6458849, mask: 219, values: [0, 0, 0, 83, 152, 152, 152] },
  { offset: 6458850, mask: 105, values: [0, 0, 0, 104, 105, 105, 105] },
  { offset: 6458851, mask: 72, values: [0, 0, 0, 72, 72, 72, 72] },
  { offset: 6458853, mask: 154, values: [0, 0, 0, 154, 154, 154, 154] },
  { offset: 6458854, mask: 13, values: [0, 0, 0, 13, 13, 13, 13] },
  { offset: 6458855, mask: 201, values: [0, 0, 0, 201, 201, 201, 201] },
  { offset: 6458857, mask: 96, values: [0, 0, 0, 96, 96, 96, 96] },
  { offset: 6458858, mask: 234, values: [0, 0, 0, 234, 234, 234, 234] },
  { offset: 6458859, mask: 70, values: [0, 0, 0, 70, 70, 70, 70] },
  { offset: 6458864, mask: 15, values: [0, 0, 0, 11, 7, 7, 7] },
  { offset: 6458872, mask: 23, values: [0, 0, 0, 23, 23, 23, 23] },
  { offset: 6458881, mask: 152, values: [0, 0, 0, 152, 152, 152, 152] },
  { offset: 6458882, mask: 105, values: [0, 0, 0, 105, 105, 105, 105] },
  { offset: 6458883, mask: 72, values: [0, 0, 0, 72, 72, 72, 72] },
  { offset: 6458885, mask: 183, values: [0, 0, 0, 179, 134, 134, 134] },
  { offset: 6458886, mask: 13, values: [0, 0, 0, 13, 13, 13, 13] },
  { offset: 6458887, mask: 201, values: [0, 0, 0, 201, 201, 201, 201] },
  { offset: 6458889, mask: 96, values: [0, 0, 0, 96, 96, 96, 96] },
  { offset: 6458890, mask: 234, values: [0, 0, 0, 234, 234, 234, 234] },
  { offset: 6458891, mask: 70, values: [0, 0, 0, 70, 70, 70, 70] },
  { offset: 6458896, mask: 8, values: [0, 0, 0, 0, 8, 8, 8] },
  { offset: 6458904, mask: 23, values: [0, 0, 0, 0, 21, 23, 23] },
  { offset: 6458913, mask: 152, values: [0, 0, 0, 0, 152, 152, 152] },
  { offset: 6458914, mask: 105, values: [0, 0, 0, 0, 105, 105, 105] },
  { offset: 6458915, mask: 72, values: [0, 0, 0, 0, 72, 72, 72] },
  { offset: 6458917, mask: 179, values: [0, 0, 0, 0, 179, 179, 179] },
  { offset: 6458918, mask: 13, values: [0, 0, 0, 0, 13, 13, 13] },
  { offset: 6458919, mask: 201, values: [0, 0, 0, 0, 201, 201, 201] },
  { offset: 6458921, mask: 96, values: [0, 0, 0, 0, 96, 96, 96] },
  { offset: 6458922, mask: 234, values: [0, 0, 0, 0, 234, 234, 234] },
  { offset: 6458923, mask: 70, values: [0, 0, 0, 0, 70, 70, 70] },
  { offset: 6458928, mask: 9, values: [0, 0, 0, 0, 9, 9, 9] },
  { offset: 6458936, mask: 23, values: [0, 0, 0, 0, 23, 23, 23] },
  { offset: 6458945, mask: 83, values: [0, 0, 0, 0, 83, 83, 83] },
  { offset: 6458946, mask: 104, values: [0, 0, 0, 0, 104, 104, 104] },
  { offset: 6458947, mask: 72, values: [0, 0, 0, 0, 72, 72, 72] },
  { offset: 6458949, mask: 154, values: [0, 0, 0, 0, 154, 154, 154] },
  { offset: 6458950, mask: 13, values: [0, 0, 0, 0, 13, 13, 13] },
  { offset: 6458951, mask: 201, values: [0, 0, 0, 0, 201, 201, 201] },
  { offset: 6458953, mask: 96, values: [0, 0, 0, 0, 96, 96, 96] },
  { offset: 6458954, mask: 234, values: [0, 0, 0, 0, 234, 234, 234] },
  { offset: 6458955, mask: 70, values: [0, 0, 0, 0, 70, 70, 70] },
  { offset: 6458960, mask: 10, values: [0, 0, 0, 0, 10, 10, 10] },
  { offset: 6458962, mask: 1, values: [0, 0, 0, 0, 1, 1, 1] },
  { offset: 6458968, mask: 23, values: [0, 0, 0, 0, 23, 23, 23] },
  { offset: 6458977, mask: 152, values: [0, 0, 0, 0, 152, 152, 152] },
  { offset: 6458978, mask: 105, values: [0, 0, 0, 0, 105, 105, 105] },
  { offset: 6458979, mask: 72, values: [0, 0, 0, 0, 72, 72, 72] },
  { offset: 6458981, mask: 129, values: [0, 0, 0, 0, 129, 129, 129] },
  { offset: 6458982, mask: 13, values: [0, 0, 0, 0, 13, 13, 13] },
  { offset: 6458983, mask: 201, values: [0, 0, 0, 0, 201, 201, 201] },
  { offset: 6458985, mask: 96, values: [0, 0, 0, 0, 96, 96, 96] },
  { offset: 6458986, mask: 234, values: [0, 0, 0, 0, 234, 234, 234] },
  { offset: 6458987, mask: 70, values: [0, 0, 0, 0, 70, 70, 70] },
  { offset: 6458992, mask: 11, values: [0, 0, 0, 0, 11, 11, 11] },
  { offset: 6459e3, mask: 23, values: [0, 0, 0, 0, 23, 23, 23] },
  { offset: 6459009, mask: 152, values: [0, 0, 0, 0, 152, 152, 152] },
  { offset: 6459010, mask: 105, values: [0, 0, 0, 0, 105, 105, 105] },
  { offset: 6459011, mask: 72, values: [0, 0, 0, 0, 72, 72, 72] },
  { offset: 6459013, mask: 179, values: [0, 0, 0, 0, 179, 179, 179] },
  { offset: 6459014, mask: 13, values: [0, 0, 0, 0, 13, 13, 13] },
  { offset: 6459015, mask: 201, values: [0, 0, 0, 0, 201, 201, 201] },
  { offset: 6459017, mask: 96, values: [0, 0, 0, 0, 96, 96, 96] },
  { offset: 6459018, mask: 234, values: [0, 0, 0, 0, 234, 234, 234] },
  { offset: 6459019, mask: 70, values: [0, 0, 0, 0, 70, 70, 70] },
  { offset: 6462916, mask: 127, values: [125, 105, 105, 105, 105, 127, 0] },
  { offset: 6462917, mask: 253, values: [28, 72, 72, 72, 72, 116, 197] },
  { offset: 6462918, mask: 255, values: [144, 101, 101, 101, 101, 138, 33] },
  { offset: 6462919, mask: 31, values: [25, 7, 7, 7, 7, 25, 22] },
  { offset: 6462932, mask: 123, values: [18, 18, 18, 18, 18, 18, 105] },
  { offset: 6462933, mask: 35, values: [149, 149, 149, 149, 149, 149, 182] },
  { offset: 6462934, mask: 146, values: [218, 218, 218, 218, 218, 218, 72] },
  { offset: 6462935, mask: 29, values: [6, 6, 6, 6, 6, 6, 27] },
  { offset: 6462948, mask: 1, values: [239, 239, 239, 239, 239, 239, 238] },
  { offset: 6462949, mask: 140, values: [184, 184, 184, 184, 184, 184, 52] },
  { offset: 6462950, mask: 90, values: [26, 26, 26, 26, 26, 26, 64] },
  { offset: 6462951, mask: 29, values: [19, 19, 19, 19, 19, 19, 14] },
  { offset: 6462964, mask: 165, values: [1, 1, 1, 1, 1, 1, 164] },
  { offset: 6462965, mask: 165, values: [32, 32, 32, 32, 32, 32, 133] },
  { offset: 6462966, mask: 178, values: [183, 183, 183, 183, 183, 183, 5] },
  { offset: 6462967, mask: 3, values: [8, 8, 8, 8, 8, 8, 11] },
  { offset: 6462980, mask: 102, values: [221, 221, 221, 221, 221, 221, 187] },
  { offset: 6462981, mask: 155, values: [28, 28, 28, 28, 28, 28, 135] },
  { offset: 6462982, mask: 113, values: [227, 227, 227, 227, 227, 227, 146] },
  { offset: 6462983, mask: 58, values: [18, 18, 18, 18, 18, 18, 40] },
  { offset: 6462996, mask: 13, values: [88, 88, 88, 88, 88, 88, 85] },
  { offset: 6462997, mask: 47, values: [116, 116, 116, 116, 116, 116, 91] },
  { offset: 6462998, mask: 32, values: [50, 50, 50, 50, 50, 50, 18] },
  { offset: 6462999, mask: 2, values: [31, 31, 31, 31, 31, 31, 29] },
  { offset: 6463012, mask: 127, values: [131, 252, 252, 252, 252, 252, 252] },
  { offset: 6463013, mask: 222, values: [162, 124, 124, 124, 124, 124, 124] },
  { offset: 6463014, mask: 176, values: [30, 174, 174, 174, 174, 174, 174] },
  { offset: 6463015, mask: 38, values: [12, 42, 42, 42, 42, 42, 42] },
  { offset: 6463044, mask: 251, values: [192, 33, 33, 33, 16, 57, 130] },
  { offset: 6463045, mask: 158, values: [203, 65, 65, 65, 83, 201, 205] },
  { offset: 6463046, mask: 253, values: [144, 132, 132, 132, 229, 120, 120] },
  { offset: 6463047, mask: 63, values: [38, 43, 43, 43, 4, 17, 39] },
  { offset: 6463108, mask: 203, values: [124, 124, 124, 124, 183, 183, 183] },
  { offset: 6463109, mask: 198, values: [187, 187, 187, 187, 125, 125, 125] },
  { offset: 6463110, mask: 51, values: [207, 207, 207, 207, 252, 252, 252] },
  { offset: 6463111, mask: 46, values: [44, 44, 44, 44, 2, 2, 2] },
  { offset: 6463124, mask: 223, values: [61, 237, 237, 237, 242, 242, 242] },
  { offset: 6463125, mask: 207, values: [86, 144, 144, 144, 91, 91, 91] },
  { offset: 6463126, mask: 191, values: [90, 255, 255, 255, 229, 229, 229] },
  { offset: 6463127, mask: 59, values: [8, 33, 33, 33, 19, 19, 19] },
  { offset: 6463156, mask: 181, values: [133, 133, 133, 133, 52, 52, 176] },
  { offset: 6463157, mask: 127, values: [46, 46, 46, 46, 83, 83, 89] },
  { offset: 6463158, mask: 157, values: [105, 105, 105, 105, 100, 100, 253] },
  { offset: 6463159, mask: 27, values: [59, 59, 59, 59, 40, 40, 33] },
  { offset: 6463172, mask: 187, values: [78, 78, 78, 78, 78, 78, 245] },
  { offset: 6463173, mask: 143, values: [32, 32, 32, 32, 32, 32, 175] },
  { offset: 6463174, mask: 187, values: [162, 162, 162, 162, 162, 162, 25] },
  { offset: 6463175, mask: 21, values: [23, 23, 23, 23, 23, 23, 2] },
  { offset: 6463188, mask: 255, values: [225, 30, 30, 140, 140, 140, 140] },
  { offset: 6463189, mask: 58, values: [65, 89, 89, 99, 99, 99, 99] },
  { offset: 6463190, mask: 222, values: [139, 87, 87, 197, 197, 197, 197] },
  { offset: 6463191, mask: 51, values: [21, 39, 39, 4, 4, 4, 4] },
  { offset: 6463220, mask: 47, values: [65, 65, 65, 65, 106, 106, 71] },
  { offset: 6463221, mask: 255, values: [229, 229, 229, 229, 69, 69, 58] },
  { offset: 6463222, mask: 255, values: [214, 214, 214, 214, 51, 51, 168] },
  { offset: 6463223, mask: 61, values: [1, 1, 1, 1, 44, 44, 29] },
  { offset: 6463236, mask: 201, values: [246, 246, 246, 246, 246, 246, 63] },
  { offset: 6463237, mask: 170, values: [14, 14, 14, 14, 14, 14, 164] },
  { offset: 6463238, mask: 121, values: [15, 15, 15, 15, 15, 15, 118] },
  { offset: 6463239, mask: 58, values: [45, 45, 45, 45, 45, 45, 23] },
  { offset: 6463252, mask: 247, values: [212, 98, 98, 98, 35, 35, 35] },
  { offset: 6463253, mask: 117, values: [250, 218, 218, 218, 143, 143, 143] },
  { offset: 6463254, mask: 255, values: [192, 253, 253, 253, 54, 54, 54] },
  { offset: 6463255, mask: 58, values: [43, 9, 9, 9, 19, 19, 19] },
  { offset: 6463284, mask: 254, values: [136, 136, 136, 136, 126, 126, 6] },
  { offset: 6463285, mask: 75, values: [110, 110, 110, 110, 39, 39, 101] },
  { offset: 6463286, mask: 251, values: [143, 143, 143, 143, 126, 126, 132] },
  { offset: 6463287, mask: 47, values: [7, 7, 7, 7, 41, 41, 10] },
  { offset: 6463300, mask: 105, values: [29, 29, 29, 29, 29, 29, 116] },
  { offset: 6463301, mask: 220, values: [199, 199, 199, 199, 199, 199, 27] },
  { offset: 6463302, mask: 118, values: [243, 243, 243, 243, 243, 243, 133] },
  { offset: 6463303, mask: 62, values: [25, 25, 25, 25, 25, 25, 39] },
  { offset: 6463316, mask: 255, values: [245, 205, 42, 42, 42, 42, 42] },
  { offset: 6463317, mask: 95, values: [99, 60, 58, 58, 58, 58, 58] },
  { offset: 6463318, mask: 127, values: [87, 24, 34, 34, 34, 34, 34] },
  { offset: 6463319, mask: 63, values: [26, 57, 38, 38, 38, 38, 38] },
  { offset: 6463348, mask: 245, values: [216, 216, 216, 216, 153, 153, 44] },
  { offset: 6463349, mask: 255, values: [78, 78, 78, 78, 130, 130, 53] },
  { offset: 6463350, mask: 247, values: [80, 80, 80, 80, 148, 148, 231] },
  { offset: 6463351, mask: 63, values: [50, 50, 50, 50, 57, 57, 12] },
  { offset: 6463364, mask: 141, values: [241, 241, 241, 241, 241, 241, 124] },
  { offset: 6463365, mask: 222, values: [142, 142, 142, 142, 142, 142, 80] },
  { offset: 6463366, mask: 56, values: [99, 99, 99, 99, 99, 99, 91] },
  { offset: 6463367, mask: 23, values: [56, 56, 56, 56, 56, 56, 47] },
  { offset: 6463380, mask: 62, values: [209, 207, 229, 229, 229, 229, 229] },
  { offset: 6463381, mask: 239, values: [137, 100, 43, 43, 43, 43, 43] },
  { offset: 6463382, mask: 119, values: [135, 226, 245, 245, 245, 245, 245] },
  { offset: 6463383, mask: 61, values: [44, 29, 33, 33, 33, 33, 33] },
  { offset: 6463412, mask: 87, values: [37, 37, 37, 37, 115, 115, 38] },
  { offset: 6463413, mask: 95, values: [102, 102, 102, 102, 59, 59, 100] },
  { offset: 6463414, mask: 222, values: [101, 101, 101, 101, 249, 249, 39] },
  { offset: 6463415, mask: 35, values: [56, 56, 56, 56, 57, 57, 27] },
  { offset: 6463428, mask: 3, values: [94, 94, 94, 94, 94, 94, 93] },
  { offset: 6463429, mask: 129, values: [103, 103, 103, 103, 103, 103, 230] },
  { offset: 6463430, mask: 29, values: [191, 191, 191, 191, 191, 191, 162] },
  { offset: 6463431, mask: 25, values: [49, 49, 49, 49, 49, 49, 40] },
  { offset: 6463444, mask: 157, values: [169, 53, 53, 184, 184, 184, 184] },
  { offset: 6463445, mask: 191, values: [49, 6, 6, 171, 171, 171, 171] },
  { offset: 6463446, mask: 255, values: [155, 96, 96, 173, 173, 173, 173] },
  { offset: 6463447, mask: 61, values: [56, 5, 5, 37, 37, 37, 37] },
  { offset: 6463476, mask: 135, values: [29, 29, 29, 29, 26, 26, 154] },
  { offset: 6463477, mask: 247, values: [18, 18, 18, 18, 86, 86, 161] },
  { offset: 6463478, mask: 199, values: [247, 247, 247, 247, 48, 48, 112] },
  { offset: 6463479, mask: 55, values: [21, 21, 21, 21, 22, 22, 32] },
  { offset: 6463492, mask: 66, values: [15, 15, 15, 15, 15, 15, 77] },
  { offset: 6463493, mask: 64, values: [173, 173, 173, 173, 173, 173, 237] },
  { offset: 6463494, mask: 197, values: [172, 172, 172, 172, 172, 172, 105] },
  { offset: 6463495, mask: 50, values: [35, 35, 35, 35, 35, 35, 17] },
  { offset: 6463508, mask: 238, values: [8, 98, 98, 98, 134, 134, 134] },
  { offset: 6463509, mask: 147, values: [250, 251, 251, 251, 105, 105, 105] },
  { offset: 6463510, mask: 222, values: [136, 78, 78, 78, 20, 20, 20] },
  { offset: 6463511, mask: 59, values: [24, 8, 8, 8, 51, 51, 51] },
  { offset: 6463540, mask: 13, values: [137, 137, 137, 137, 132, 137, 137] },
  { offset: 6463541, mask: 14, values: [173, 173, 173, 173, 163, 173, 173] },
  { offset: 6463542, mask: 18, values: [255, 255, 255, 255, 237, 255, 255] },
  { offset: 6463543, mask: 12, values: [37, 37, 37, 37, 41, 37, 37] },
  { offset: 6463588, mask: 208, values: [128, 128, 128, 128, 80, 80, 128] },
  { offset: 6463589, mask: 163, values: [47, 47, 47, 47, 140, 140, 47] },
  { offset: 6463590, mask: 108, values: [106, 106, 106, 106, 6, 6, 106] },
  { offset: 6463591, mask: 46, values: [8, 8, 8, 8, 38, 38, 8] },
  { offset: 6463620, mask: 214, values: [227, 227, 227, 227, 165, 165, 113] },
  { offset: 6463621, mask: 250, values: [110, 110, 110, 110, 214, 214, 140] },
  { offset: 6463622, mask: 127, values: [172, 172, 172, 172, 161, 161, 211] },
  { offset: 6463623, mask: 31, values: [21, 21, 21, 21, 15, 15, 0] },
  { offset: 6463636, mask: 161, values: [156, 156, 156, 156, 156, 156, 61] },
  { offset: 6463637, mask: 138, values: [35, 35, 35, 35, 35, 35, 169] },
  { offset: 6463638, mask: 177, values: [59, 59, 59, 59, 59, 59, 138] },
  { offset: 6463639, mask: 20, values: [19, 19, 19, 19, 19, 19, 7] },
  { offset: 6463652, mask: 225, values: [57, 57, 57, 57, 57, 57, 216] },
  { offset: 6463653, mask: 110, values: [52, 52, 52, 52, 52, 52, 90] },
  { offset: 6463654, mask: 241, values: [30, 30, 30, 30, 30, 30, 239] },
  { offset: 6463655, mask: 43, values: [56, 56, 56, 56, 56, 56, 19] },
  { offset: 6463668, mask: 111, values: [255, 255, 255, 255, 255, 255, 144] },
  { offset: 6463669, mask: 175, values: [30, 30, 30, 30, 30, 30, 177] },
  { offset: 6463670, mask: 212, values: [70, 70, 70, 70, 70, 70, 146] },
  { offset: 6463671, mask: 18, values: [37, 37, 37, 37, 37, 37, 55] },
  { offset: 6463684, mask: 244, values: [243, 7, 7, 7, 7, 7, 7] },
  { offset: 6463686, mask: 247, values: [94, 169, 169, 169, 169, 169, 169] },
  { offset: 6463687, mask: 60, values: [42, 22, 22, 22, 22, 22, 22] },
  { offset: 6463700, mask: 10, values: [36, 46, 46, 46, 46, 46, 46] },
  { offset: 6463701, mask: 165, values: [215, 114, 114, 114, 114, 114, 114] },
  { offset: 6463702, mask: 6, values: [19, 21, 21, 21, 21, 21, 21] },
  { offset: 6463703, mask: 17, values: [26, 11, 11, 11, 11, 11, 11] },
  { offset: 6463716, mask: 188, values: [100, 100, 100, 100, 100, 100, 216] },
  { offset: 6463717, mask: 184, values: [35, 35, 35, 35, 35, 35, 155] },
  { offset: 6463718, mask: 73, values: [66, 66, 66, 66, 66, 66, 11] },
  { offset: 6463719, mask: 32, values: [46, 46, 46, 46, 46, 46, 14] },
  { offset: 6463732, mask: 179, values: [191, 12, 191, 191, 191, 191, 191] },
  { offset: 6463733, mask: 236, values: [196, 40, 196, 196, 196, 196, 196] },
  { offset: 6463734, mask: 196, values: [35, 231, 35, 35, 35, 35, 35] },
  { offset: 6463735, mask: 37, values: [55, 18, 55, 55, 55, 55, 55] },
  { offset: 6463748, mask: 27, values: [193, 218, 218, 218, 193, 193, 193] },
  { offset: 6463749, mask: 57, values: [100, 93, 93, 93, 100, 100, 100] },
  { offset: 6463750, mask: 80, values: [144, 192, 192, 192, 144, 144, 144] },
  { offset: 6463751, mask: 45, values: [7, 42, 42, 42, 7, 7, 7] },
  { offset: 6463764, mask: 148, values: [207, 91, 91, 207, 207, 207, 207] },
  { offset: 6463765, mask: 73, values: [92, 21, 21, 92, 92, 92, 92] },
  { offset: 6463766, mask: 212, values: [246, 34, 34, 246, 246, 246, 246] },
  { offset: 6463767, mask: 26, values: [11, 17, 17, 11, 11, 11, 11] },
  { offset: 6463780, mask: 100, values: [56, 56, 56, 56, 120, 92, 92] },
  { offset: 6463781, mask: 213, values: [97, 97, 97, 97, 36, 241, 241] },
  { offset: 6463782, mask: 251, values: [202, 202, 202, 202, 105, 17, 17] },
  { offset: 6463783, mask: 15, values: [23, 23, 23, 23, 17, 28, 28] },
  { offset: 6463796, mask: 73, values: [60, 117, 117, 117, 117, 117, 60] },
  { offset: 6463797, mask: 30, values: [179, 173, 173, 173, 173, 173, 179] },
  { offset: 6463798, mask: 199, values: [226, 37, 37, 37, 37, 37, 226] },
  { offset: 6463799, mask: 20, values: [32, 52, 52, 52, 52, 52, 32] },
  { offset: 6463812, mask: 205, values: [184, 184, 184, 184, 184, 184, 117] },
  { offset: 6463813, mask: 46, values: [52, 52, 52, 52, 52, 52, 26] },
  { offset: 6463814, mask: 242, values: [32, 32, 32, 32, 32, 32, 210] },
  { offset: 6463815, mask: 27, values: [59, 59, 59, 59, 59, 59, 32] },
  { offset: 6463828, mask: 125, values: [157, 157, 157, 157, 224, 224, 157] },
  { offset: 6463829, mask: 36, values: [177, 177, 177, 177, 149, 149, 177] },
  { offset: 6463830, mask: 189, values: [182, 182, 182, 182, 11, 11, 182] },
  { offset: 6463831, mask: 19, values: [42, 42, 42, 42, 57, 57, 42] },
  { offset: 6463844, mask: 5, values: [165, 165, 165, 165, 165, 165, 160] },
  { offset: 6463845, mask: 17, values: [235, 235, 235, 235, 235, 235, 250] },
  { offset: 6463846, mask: 57, values: [107, 107, 107, 107, 107, 107, 82] },
  { offset: 6463847, mask: 3, values: [24, 24, 24, 24, 24, 24, 27] },
  { offset: 6463860, mask: 189, values: [177, 177, 177, 177, 157, 157, 4] },
  { offset: 6463861, mask: 252, values: [55, 55, 55, 55, 215, 215, 43] },
  { offset: 6463862, mask: 127, values: [174, 174, 174, 174, 211, 211, 253] },
  { offset: 6463863, mask: 51, values: [25, 25, 25, 25, 11, 11, 58] },
  { offset: 6463876, mask: 187, values: [40, 40, 40, 40, 163, 163, 17] },
  { offset: 6463877, mask: 15, values: [228, 228, 228, 228, 238, 238, 225] },
  { offset: 6463878, mask: 187, values: [237, 237, 237, 237, 198, 198, 119] },
  { offset: 6463879, mask: 31, values: [12, 12, 12, 12, 0, 0, 19] },
  { offset: 6464036, mask: 114, values: [20, 102, 20, 20, 20, 20, 20] },
  { offset: 6464037, mask: 126, values: [133, 251, 133, 133, 133, 133, 133] },
  { offset: 6464038, mask: 85, values: [163, 246, 163, 163, 163, 163, 163] },
  { offset: 6464039, mask: 38, values: [41, 15, 41, 41, 41, 41, 41] },
  { offset: 6464042, mask: 1, values: [0, 1, 0, 0, 0, 0, 0] },
  { offset: 6464052, mask: 55, values: [224, 215, 215, 215, 224, 224, 224] },
  { offset: 6464053, mask: 3, values: [59, 56, 56, 56, 59, 59, 59] },
  { offset: 6464054, mask: 122, values: [254, 132, 132, 132, 254, 254, 254] },
  { offset: 6464056, mask: 1, values: [0, 1, 0, 0, 0, 0, 0] },
  { offset: 6464058, mask: 1, values: [0, 1, 0, 0, 0, 0, 0] },
  { offset: 6464068, mask: 192, values: [107, 171, 171, 107, 107, 107, 107] },
  { offset: 6464069, mask: 48, values: [112, 64, 64, 112, 112, 112, 112] },
  { offset: 6464070, mask: 230, values: [175, 73, 73, 175, 175, 175, 175] },
  { offset: 6464071, mask: 57, values: [15, 54, 54, 15, 15, 15, 15] },
  { offset: 6464072, mask: 2, values: [0, 2, 0, 0, 0, 0, 0] },
  { offset: 6464074, mask: 1, values: [0, 1, 0, 0, 0, 0, 0] },
  { offset: 6464084, mask: 175, values: [160, 160, 160, 160, 139, 139, 5] },
  { offset: 6464085, mask: 228, values: [242, 242, 242, 242, 182, 182, 22] },
  { offset: 6464086, mask: 119, values: [94, 94, 94, 94, 9, 9, 46] },
  { offset: 6464087, mask: 31, values: [53, 53, 53, 53, 42, 42, 43] },
  { offset: 6495537, mask: 14, values: [8, 6, 6, 6, 6, 6, 6] },
  { offset: 6496176, mask: 19, values: [0, 0, 0, 0, 0, 19, 19] },
  { offset: 6496177, mask: 248, values: [0, 0, 0, 0, 0, 248, 248] },
  { offset: 6496178, mask: 134, values: [0, 0, 0, 0, 0, 134, 134] },
  { offset: 6496179, mask: 185, values: [0, 0, 0, 0, 0, 185, 185] },
  { offset: 6496180, mask: 2, values: [0, 0, 0, 0, 0, 2, 2] },
  { offset: 6514787, mask: 1, values: [0, 0, 1, 1, 1, 1, 0] },
  { offset: 6514788, mask: 247, values: [0, 0, 98, 129, 99, 52, 0] },
  { offset: 6514789, mask: 255, values: [0, 0, 87, 35, 128, 30, 0] },
  { offset: 6514790, mask: 207, values: [0, 0, 12, 141, 134, 201, 0] },
  { offset: 6514791, mask: 67, values: [0, 0, 65, 65, 66, 66, 0] },
  { offset: 6859362, mask: 252, values: [211, 79, 79, 79, 79, 211, 43] },
  { offset: 6859363, mask: 121, values: [214, 151, 151, 151, 151, 214, 175] },
  { offset: 6925456, mask: 19, values: [0, 0, 0, 0, 0, 19, 19] },
  { offset: 6925457, mask: 248, values: [0, 0, 0, 0, 0, 248, 248] },
  { offset: 6925458, mask: 134, values: [0, 0, 0, 0, 0, 134, 134] },
  { offset: 6925459, mask: 185, values: [0, 0, 0, 0, 0, 185, 185] },
  { offset: 6925460, mask: 2, values: [0, 0, 0, 0, 0, 2, 2] }
];
var GILGAMESH_COUNTER_POINTS = [
  { offset: 16644, values: [124, 124, 126, 128, 129, 129, 130] },
  { offset: 16708, values: [343, 343, 343, 343, 344, 344, 344] },
  { offset: 207652, values: [0, 0, 1, 1, 1, 1, 1] },
  { offset: 323268, values: [2650, 2650, 2655, 2660, 2665, 2665, 2670] }
];
var GILGAMESH_DETECTION_OFFSETS = [
  281059,
  281060,
  281129,
  281153,
  281275,
  281981,
  282401,
  282402,
  282404,
  282531,
  282542,
  282543,
  282562,
  282586,
  282587,
  282588,
  282589,
  282596,
  284518,
  284526,
  284548,
  284864,
  284868,
  284998,
  285006,
  285366,
  285374,
  285742,
  286884,
  286894,
  288356,
  288630,
  288638,
  289568,
  290900,
  290910,
  294774,
  294782
];

// src/domain/rebirth/gilgameshPhases.ts
var GILGAMESH_PHASES = [
  {
    index: 0,
    id: "arrival",
    label: "Arrival",
    description: "Just arrived at Gilgamesh Island. The Genji gate has not been touched and the gauntlet is locked.",
    saveId: 12
  },
  {
    index: 1,
    id: "gauntlet-unlocked",
    label: "Gauntlet unlocked",
    description: "The gate has been activated (protorelics surrendered) and all three summon gauntlet battles are available.",
    saveId: 13
  },
  {
    index: 2,
    id: "fight-1-done",
    label: "After fight 1",
    description: "Titan & Bahamut Arisen defeated. Two gauntlet battles remain.",
    saveId: 14
  },
  {
    index: 3,
    id: "fight-2-done",
    label: "After fight 2",
    description: "Odin & Alexander Arisen also defeated. One gauntlet battle remains.",
    saveId: 15
  },
  {
    index: 4,
    id: "fight-3-done",
    label: "After fight 3",
    description: "Phoenix & Kujata Arisen also defeated. The path to Gilgamesh is open.",
    saveId: 16
  },
  {
    index: 5,
    id: "before-gilgamesh",
    label: "Before Gilgamesh",
    description: "Standing in Gilgamesh's hall with the duel not yet initiated.",
    saveId: 17
  },
  {
    index: 6,
    id: "complete",
    label: "Completed",
    description: "Gilgamesh defeated with all rewards and cutscenes done.",
    saveId: 18
  }
];
var DETECTION_SET = new Set(GILGAMESH_DETECTION_OFFSETS);
var MIN_DETECTION_RATIO = 0.9;
var MIN_DETECTION_LEAD = 2;
function detectGilgameshPhase(view) {
  const detectionPoints = GILGAMESH_PATCH_POINTS.filter((point) => DETECTION_SET.has(point.offset));
  const perPhase = GILGAMESH_PHASES.map(() => 0);
  for (const point of detectionPoints) {
    if (point.offset >= view.byteLength) continue;
    const current = view.getUint8(point.offset) & point.mask;
    point.values.forEach((value, phase) => {
      if ((value & point.mask) === current) {
        perPhase[phase] += 1;
      }
    });
  }
  let best = 0;
  for (let i = 1; i < perPhase.length; i++) {
    if (perPhase[i] > perPhase[best]) best = i;
  }
  const sorted = [...perPhase].sort((a, b) => b - a);
  const confident = detectionPoints.length > 0 && perPhase[best] >= detectionPoints.length * MIN_DETECTION_RATIO && (sorted.length < 2 || perPhase[best] - sorted[1] >= MIN_DETECTION_LEAD);
  return {
    detectedIndex: confident ? best : null,
    bestMatches: perPhase[best] ?? 0,
    totalPoints: detectionPoints.length,
    perPhase
  };
}
function previewGilgameshPhaseRevert(view, targetIndex) {
  assertPhaseIndex(targetIndex);
  const detection = detectGilgameshPhase(view);
  let byteChanges = 0;
  for (const point of GILGAMESH_PATCH_POINTS) {
    if (point.offset >= view.byteLength) continue;
    const current = view.getUint8(point.offset);
    const next = current & ~point.mask | point.values[targetIndex] & point.mask;
    if (next !== current) byteChanges += 1;
  }
  const countersSkipped = detection.detectedIndex === null;
  const counterAdjustments = [];
  if (!countersSkipped) {
    for (const counter of GILGAMESH_COUNTER_POINTS) {
      if (counter.offset + 4 > view.byteLength) continue;
      const delta = counter.values[targetIndex] - counter.values[detection.detectedIndex];
      if (delta === 0) continue;
      const current = view.getUint32(counter.offset, true);
      counterAdjustments.push({ offset: counter.offset, current, next: Math.max(0, current + delta) });
    }
  }
  return {
    detection,
    targetIndex,
    byteChanges,
    counterAdjustments,
    countersSkipped,
    alreadyAtTarget: detection.detectedIndex === targetIndex && byteChanges === 0
  };
}
function applyGilgameshPhaseRevert(view, targetIndex) {
  assertPhaseIndex(targetIndex);
  const preview = previewGilgameshPhaseRevert(view, targetIndex);
  let bytesChanged = 0;
  for (const point of GILGAMESH_PATCH_POINTS) {
    if (point.offset >= view.byteLength) continue;
    const current = view.getUint8(point.offset);
    const next = current & ~point.mask | point.values[targetIndex] & point.mask;
    if (next !== current) {
      view.setUint8(point.offset, next);
      bytesChanged += 1;
    }
  }
  for (const adjustment of preview.counterAdjustments) {
    view.setUint32(adjustment.offset, adjustment.next, true);
  }
  return {
    bytesChanged,
    countersAdjusted: preview.counterAdjustments.length,
    countersSkipped: preview.countersSkipped,
    detectedIndex: preview.detection.detectedIndex,
    targetIndex
  };
}
function assertPhaseIndex(index) {
  if (!Number.isInteger(index) || index < 0 || index >= GILGAMESH_PHASES.length) {
    throw new Error(`Unknown Gilgamesh phase index: ${index}`);
  }
}

// scripts/buildGilgameshProbes2026.entry.ts
var ROOT = process.cwd();
var OUT = path.join(ROOT, "output", "gilgamesh-probes");
var probes = [
  {
    dir: "probe-e-complete-to-gauntlet-unlocked",
    source: 18,
    target: 1,
    note: "THE BIG ONE: from a fully completed island back to 'gauntlet unlocked'. Expected: all three summon fights replayable, Gilgamesh door closed, Gilgamesh (not Chadley) appears after redoing the gauntlet."
  },
  {
    dir: "probe-f-complete-to-before-gilgamesh",
    source: 18,
    target: 5,
    note: "From completed back to 'before Gilgamesh'. Expected: walk up to Gilgamesh in his hall and re-fight him; the three gauntlet fights stay completed."
  },
  {
    dir: "probe-g-fight2-to-arrival",
    source: 15,
    target: 0,
    note: "From mid-gauntlet (2 fights done) back to 'arrival'. Expected: gate not activated, gauntlet locked, island as if just arrived."
  },
  {
    dir: "probe-h-arrival-to-fight3-done",
    source: 12,
    target: 4,
    note: "Forward jump: from arrival to 'after fight 3'. Expected: all three fights marked done and the path to Gilgamesh open without ever fighting."
  }
];
var readme = [
  "# Gilgamesh phase-revert probe saves (2026-06-12)",
  "",
  "Each folder contains a capture save patched with the production phase-revert",
  "engine. Copy the .sav into your save directory, load it, travel/observe the",
  "island state, ideally fight what should be fightable, then save to a NEW",
  "slot and keep the game-resaved file.",
  "",
  "Note: inventory is never touched, so protorelics/rewards stay as the source",
  "save had them.",
  ""
];
for (const probe of probes) {
  const sourceName = `ff7rebirth${String(probe.source).padStart(3, "0")}.sav`;
  const buffer = readFileSync(path.join(ROOT, "saves", "Gilgamesh Saves", sourceName));
  const view = new DataView(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  const result = applyGilgameshPhaseRevert(view, probe.target);
  const redetected = detectGilgameshPhase(view);
  if (redetected.detectedIndex !== probe.target) {
    throw new Error(`${probe.dir}: re-detection failed (${redetected.detectedIndex})`);
  }
  const dir = path.join(OUT, probe.dir);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, sourceName), Buffer.from(view.buffer));
  const phase = GILGAMESH_PHASES[probe.target];
  console.log(`${probe.dir}: save ${probe.source} -> ${phase.label} (${result.bytesChanged} bytes, ${result.countersAdjusted} counters)`);
  readme.push(`## ${probe.dir}`, "", `- Source: saves/Gilgamesh Saves/${sourceName}`, `- Target phase: ${phase.label} (${phase.description})`, `- ${probe.note}`, "");
}
writeFileSync(path.join(OUT, "README.md"), readme.join("\n"));
console.log(`
Probes written to ${OUT}`);
