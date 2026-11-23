export const calls = [];

export async function invoke(command, args) {
  calls.push({ command, args });
  return undefined;
}

export function resetCalls() {
  calls.length = 0;
}
