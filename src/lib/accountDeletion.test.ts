import { describe, expect, it } from "vitest";

import { deletionLines } from "./accountDeletion";

describe("deletionLines", () => {
  it("says for each tracker whether it goes, stays or changes hands", () => {
    expect(
      deletionLines({
        deleted: ["Private"],
        kept: [
          { name: "Home", newOwner: "Robin" },
          { name: "Holiday", newOwner: null },
        ],
      }),
    ).toEqual([
      "Private is deleted with all its bookings.",
      "Home stays, including your bookings. Robin becomes the owner.",
      "Holiday stays for the other members, including your bookings.",
    ]);
  });
});
