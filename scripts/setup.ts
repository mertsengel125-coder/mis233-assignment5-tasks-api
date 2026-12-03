// Arif Mert Şengel — 2024501012
/** Generate local-only credentials without overwriting real environment settings. */
export async function setup(path = ".env", template = ".env.example") {
  let content: string;
  try {
    content = await Deno.readTextFile(path);
  } catch (err) {
    if (!(err instanceof Deno.errors.NotFound)) throw err;
    content = await Deno.readTextFile(template);
  }
  const placeholders = new Set([
    "generate_with_deno_task_setup",
    "generate_a_separate_test_secret",
    "replace_with_an_independent_random_secret",
    "development-only-secret-not-for-production-2024501012",
    "dev-secret",
    "change-me",
  ]);
  for (const name of ["JWT_SECRET", "DEMO_PASSWORD"]) {
    const pattern = new RegExp("^" + name + "=(.*)$", "m");
    const rawValue = pattern.exec(content)?.[1]?.trim();
    const value = rawValue?.replace(/^(["'])(.*)\1$/, "$2");
    if (!value || placeholders.has(value.toLowerCase())) {
      const random = crypto.randomUUID().replaceAll("-", "") +
        crypto.randomUUID().replaceAll("-", "");
      if (pattern.test(content)) content = content.replace(pattern, name + "=" + random);
      else content += "\n" + name + "=" + random + "\n";
    }
  }
  await Deno.writeTextFile(path, content, { mode: 0o600 });
  if (Deno.build.os !== "windows") await Deno.chmod(path, 0o600);
}
if (import.meta.main) {
  await setup();
  console.log("Local .env ready; credential values were not printed.");
}
