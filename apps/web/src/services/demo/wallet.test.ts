import { describe, expect, it } from "vitest";
import { nextWalletBalance } from "./wallet";

describe("integer SkillCoin balances", () => {
  it("keeps supply while moving available coins to reserve and back", () => {
    const held = nextWalletBalance(
      { available: 300, reserved: 0 },
      {
        availableDelta: -100,
        reservedDelta: 100,
      },
    );
    expect(held).toEqual({ available: 200, reserved: 100 });
    expect(
      nextWalletBalance(held, { availableDelta: 100, reservedDelta: -100 }),
    ).toEqual({ available: 300, reserved: 0 });
  });

  it("rejects negative, fractional and duplicate releases", () => {
    expect(() =>
      nextWalletBalance(
        { available: 60, reserved: 0 },
        {
          availableDelta: -100,
          reservedDelta: 100,
        },
      ),
    ).toThrow("insufficient_coins");
    expect(() =>
      nextWalletBalance(
        { available: 300, reserved: 0 },
        {
          availableDelta: 100,
          reservedDelta: -100,
        },
      ),
    ).toThrow("insufficient_coins");
    expect(() =>
      nextWalletBalance(
        { available: 300, reserved: 0 },
        {
          availableDelta: 0.5,
          reservedDelta: 0,
        },
      ),
    ).toThrow("insufficient_coins");
  });
});
