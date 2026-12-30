export function loadHallRenderer() {
  return import("@/features/theatre/renderers/HallAuditorium").then(module => module.HallAuditorium);
}
