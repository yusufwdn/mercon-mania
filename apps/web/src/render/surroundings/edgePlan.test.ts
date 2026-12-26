import { describe, expect, it } from "vitest";
import { MOSQUE_CLEARANCE, planEdgeProps, themeKinds, type EdgeTheme } from "./edgePlan";
import { streetRect } from "./surroundingsPlan";

const STREET = streetRect(21, 15);
const THEMES: EdgeTheme[] = ["lapangan", "pinggirKali"];

describe("planEdgeProps", () => {
  for (const theme of THEMES) {
    describe(theme, () => {
      const props = planEdgeProps(theme, STREET, 2026);

      it("gives the same layout for the same seed", () => {
        expect(planEdgeProps(theme, STREET, 2026)).toEqual(props);
        expect(planEdgeProps(theme, STREET, 2027)).not.toEqual(props);
      });

      it("keeps every prop out of the spectator street", () => {
        for (const prop of props) {
          const insideX = prop.x > STREET.minX && prop.x < STREET.maxX;
          const insideZ = prop.z > STREET.minZ && prop.z < STREET.maxZ;
          expect(insideX && insideZ).toBe(false);
        }
      });

      it("never stacks two props on the same spot", () => {
        for (const [index, prop] of props.entries()) {
          for (const other of props.slice(index + 1)) {
            expect(Math.hypot(prop.x - other.x, prop.z - other.z)).toBeGreaterThan(0.6);
          }
        }
      });

      it("uses every kind of its theme over a few seeds", () => {
        const used = new Set([1, 2, 3].flatMap((seed) => planEdgeProps(theme, STREET, seed).map((prop) => prop.kind)));
        expect([...used].sort()).toEqual(themeKinds(theme).sort());
      });
    });
  }

  it("leaves the middle of the north side of Lapangan free for the mosque", () => {
    const middleX = (STREET.minX + STREET.maxX) / 2;
    const north = planEdgeProps("lapangan", STREET, 5).filter((prop) => prop.z < STREET.minZ);
    const blocking = north.filter((prop) => Math.abs(prop.x - middleX) < MOSQUE_CLEARANCE / 2 - 0.5);
    expect(blocking).toHaveLength(0);
  });
});
