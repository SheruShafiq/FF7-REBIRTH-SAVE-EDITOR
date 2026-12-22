import { getBitflag, getInt, setInt } from "../../core/byteOps";
import { QUEENS_BLOOD_DEFEATED_OFFSET, queensBloodPlayerFlags } from "./dashboardDefinitions";

/** Keeps the win counter equal to the number of beaten opponents, as it is in every game-written save. */
export function syncQueensBloodCounter(): void {
  const wins = queensBloodPlayerFlags.filter((flag) => getBitflag(flag.offset, flag.bit)).length;

  if (getInt(QUEENS_BLOOD_DEFEATED_OFFSET, "uint32") !== wins) {
    setInt(QUEENS_BLOOD_DEFEATED_OFFSET, "uint32", wins);
  }
}
