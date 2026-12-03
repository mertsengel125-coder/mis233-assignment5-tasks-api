// Arif Mert Şengel — 2024501012
import { ApiError } from "./errors.ts";
export class Attachments {
  constructor(private dir: string) {}
  async save(file: File) {
    if (file.size > 1_000_000) throw new ApiError(413, "file too large");
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      throw new ApiError(415, "unsupported file type");
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const png = [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n);
    const jpeg = bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 &&
      bytes[2] === 255;
    if ((file.type === "image/png" && !png) || (file.type === "image/jpeg" && !jpeg)) {
      throw new ApiError(415, "file content does not match its type");
    }
    await Deno.mkdir(this.dir, { recursive: true });
    const name = crypto.randomUUID() + (png ? ".png" : ".jpg");
    await Deno.writeFile(this.path(name), bytes, { createNew: true });
    return name;
  }
  private path(name: string) {
    if (!/^[\da-f-]{36}\.(png|jpg)$/.test(name)) {
      throw new Error("invalid stored attachment name");
    }
    return `${this.dir}/${name}`;
  }
  async read(name: string) {
    try {
      return await Deno.readFile(this.path(name));
    } catch (err) {
      if (err instanceof Deno.errors.NotFound) {
        throw new ApiError(404, "attachment not found");
      }
      throw err;
    }
  }
  async remove(name: string) {
    try {
      await Deno.remove(this.path(name));
    } catch (err) {
      if (!(err instanceof Deno.errors.NotFound)) throw err;
    }
  }
}
