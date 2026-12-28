/** Keep stored module IDs stable. The API enforces the same availability on reads and writes. */
const availableModules = new Set(["turnos", "pedidos"]);

export function isModuleAvailable(id: string): boolean {
  return availableModules.has(id);
}
