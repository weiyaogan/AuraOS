const stubUrl = new URL('./tauri-core-stub.mjs', import.meta.url).href;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@tauri-apps/api/core') {
    return { url: stubUrl, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
