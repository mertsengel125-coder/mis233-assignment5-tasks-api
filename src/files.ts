// Arif Mert Şengel — 2024501012
import { ApiError } from "./errors.ts";
import type { Db } from "./db.ts";
export class Attachments {
  constructor(private dir: string, private backup?: Db) {}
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
    if (this.backup) {
      try {
        await this.backup.client.execute({
          sql: "INSERT INTO attachment_blobs(name,content) VALUES (?,?)",
          args: [name, bytes],
        });
      } catch (err) {
        await Deno.remove(this.path(name));
        throw err;
      }
    }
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
        if (this.backup) {
          const result = await this.backup.client.execute({
            sql: "SELECT content FROM attachment_blobs WHERE name=?",
            args: [name],
          });
          const value = result.rows[0]?.content;
          if (value instanceof ArrayBuffer) return new Uint8Array(value);
        }
        throw new ApiError(404, "attachment not found");
      }
      throw err;
    }
  }
  async remove(name: string) {
    this.path(name);
    if (this.backup) {
      await this.backup.client.execute({
        sql: "DELETE FROM attachment_blobs WHERE name=?",
        args: [name],
      });
    }
    try {
      await Deno.remove(this.path(name));
    } catch (err) {
      if (!(err instanceof Deno.errors.NotFound)) throw err;
    }
  }
}
