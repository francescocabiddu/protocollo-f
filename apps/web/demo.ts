import { steps } from "../../packages/model";
export function simulation() {
  const now = Date.now();
  const data: any = {
    name: "Agente Alfa",
    id: "OP-ALFA",
    v: {
      id: "PF-DEMO",
      from: now - 86400000,
      until: now + 364 * 86400000,
      generation: 1,
    },
    events: [],
    missions: [],
  };
  return async (path: string, b?: any) => {
    if (path === "voucher/redeem" && !data.v.mission) {
      data.v.mission = "F-TRAINING";
      data.missions.push({
        ...b,
        id: data.v.mission,
        at: Date.now(),
        status: "requested",
      });
    }
    const m = data.missions[0];
    if (m) {
      const i = Math.min(3, Math.floor((Date.now() - m.at) / 4500));
      data.notification = Date.now() - m.at > 1500 ? "sent" : "pending";
      m.status = steps[i];
      m.updated = m.at + i * 4500;
      data.events = steps
        .slice(0, i + 1)
        .map((action, j) => ({ action, at: m.at + j * 4500, mission: m.id }));
    }
    return { data: structuredClone(data), now: Date.now() };
  };
}
