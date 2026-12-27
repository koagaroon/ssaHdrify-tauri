/// <reference types="node" />

import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

async function readText(relativePath: string): Promise<string> {
  return readFile(new URL(relativePath, import.meta.url), "utf8");
}

describe("release configuration contract", () => {
  it("permits native IPC without allowing external network connections", async () => {
    const config = JSON.parse(await readText("../../src-tauri/tauri.conf.json")) as {
      app: { security: { csp: string; devCsp: string } };
    };
    const sources = (csp: string, directive: string) =>
      csp
        .split(";")
        .map((value) => value.trim().split(/\s+/u))
        .find((parts) => parts[0] === directive)
        ?.slice(1) ?? [];
    expect(new Set(sources(config.app.security.csp, "connect-src"))).toEqual(
      new Set(["ipc:", "http://ipc.localhost", "https://ipc.localhost"])
    );
    expect(sources(config.app.security.csp, "script-src")).toEqual(["'self'"]);
    expect(sources(config.app.security.csp, "object-src")).toEqual(["'none'"]);
    expect(sources(config.app.security.devCsp, "connect-src")).toEqual(
      expect.arrayContaining(["ipc:", "http://ipc.localhost", "https://ipc.localhost"])
    );
  });
  it("keeps manifest and lockfile versions synchronized", async () => {
    const packageJson = JSON.parse(await readText("../../package.json")) as {
      version: string;
    };
    const packageLock = JSON.parse(await readText("../../package-lock.json")) as {
      version: string;
      packages: Record<string, { version?: string }>;
    };
    const cargoToml = await readText("../../src-tauri/Cargo.toml");
    const cargoLock = await readText("../../src-tauri/Cargo.lock");
    const cargoManifestVersion = /^version = "([^"]+)"$/mu.exec(cargoToml)?.[1];
    const cargoLockVersion = /\[\[package\]\]\r?\nname = "ssahdrify"\r?\nversion = "([^"]+)"/u.exec(
      cargoLock
    )?.[1];

    expect(packageLock.version).toBe(packageJson.version);
    expect(packageLock.packages[""]?.version).toBe(packageJson.version);
    expect(cargoManifestVersion).toBe(packageJson.version);
    expect(cargoLockVersion).toBe(packageJson.version);
  });

  it("opens in Chinese and links both guides to the matching stable source archive", async () => {
    const { version } = JSON.parse(await readText("../../package.json")) as { version: string };
    const chinese = await readText("../../README.md");
    const english = await readText("../../README-EN.md");
    const legacyIndex = await readText("../../README-CN.md");
    expect(chinese).toContain("[English](README-EN.md)");
    expect(english).toContain("[简体中文](README.md)");
    expect(legacyIndex).toContain("](README.md)");
    if (!version.includes("-")) {
      for (const text of [chinese, english]) {
        expect(text).toContain(`ssahdrify_v${version}_source.tar.gz`);
        expect(text).toContain(`ssahdrify-v${version}-source`);
      }
    }
  });

  it("keeps the same individually copyable Windows commands in both guides", async () => {
    const commands = async (path: string) => {
      const guide = await readText(path);
      expect(guide).not.toContain("--lang auto");
      const examples: string[] = [];
      for (const [, language, body = ""] of guide.matchAll(/^```(\w*)\r?\n([\s\S]*?)^```$/gmu)) {
        if (!/^(?:\.\\)?ssahdrify-cli(?:\.exe)? /mu.test(body)) continue;
        expect(language).toBe("text");
        const command = body.replace(/`\r?\n\s*/gu, "").trim();
        expect(command).toMatch(/^\.\\ssahdrify-cli\.exe [^\r\n]+$/u);
        examples.push(command);
      }
      expect(examples).toContain(".\\ssahdrify-cli.exe --help");
      return examples;
    };
    expect(await commands("../../README-EN.md")).toEqual(await commands("../../README.md"));
  });

  it("keeps one Node build line and the declared Rust floor aligned with the tested pin", async () => {
    const packageJson = JSON.parse(await readText("../../package.json")) as {
      engines: { node: string };
    };
    const packageLock = JSON.parse(await readText("../../package-lock.json")) as {
      packages: Record<string, { engines?: { node?: string } }>;
    };
    const cargoToml = await readText("../../src-tauri/Cargo.toml");
    const rustToolchain = await readText("../../rust-toolchain.toml");
    const rustFloor = /^rust-version = "(\d+\.\d+\.\d+)"$/mu.exec(cargoToml)?.[1];
    const rustPin = /^channel = "(\d+\.\d+\.\d+)"$/mu.exec(rustToolchain)?.[1];

    expect(packageJson.engines.node).toMatch(/^\^\d+\.\d+\.\d+$/u);
    expect(packageLock.packages[""]?.engines?.node).toBe(packageJson.engines.node);
    expect(rustPin).toBeDefined();
    expect(rustFloor).toBe(rustPin);
  });

  it("pins the native GUI and CLI release build composition", async () => {
    const packageJson = JSON.parse(await readText("../../package.json")) as {
      scripts: Record<string, string>;
    };
    const tauriConfig = JSON.parse(await readText("../../src-tauri/tauri.conf.json")) as {
      build: { beforeBuildCommand: string };
    };
    const cargoToml = await readText("../../src-tauri/Cargo.toml");

    expect(packageJson.scripts["build:all"]).toBe("npm run tauri build && npm run build:cli");
    expect(packageJson.scripts.tauri).toBe("tauri");
    expect(packageJson.scripts.build).toBe("npm run typecheck:ts7 && vite build");
    expect(packageJson.scripts["build:engine"]).toBe("node scripts/build-engine.mjs");
    expect(packageJson.scripts["build:cli"]).toBe(
      "npm run typecheck:ts7 && npm run build:engine && cargo build --release --bin ssahdrify-cli --manifest-path src-tauri/Cargo.toml"
    );
    expect(tauriConfig.build.beforeBuildCommand).toBe("npm run build");
    expect(cargoToml).toMatch(/^default-run = "ssahdrify"$/mu);
    expect(cargoToml).toMatch(
      /\[\[bin\]\]\r?\nname = "ssahdrify-cli"\r?\npath = "src\/bin\/cli\/main\.rs"/u
    );
  });

  it("keeps the license document out of the interactive app and the reader out of main-window permissions", async () => {
    const capability = JSON.parse(await readText("../../src-tauri/capabilities/default.json")) as {
      windows: string[];
    };
    expect(capability.windows).toEqual(["main"]);
    for (const file of ["../main.tsx", "../App.tsx", "../LicenseLink.tsx"]) {
      expect(await readText(file)).not.toMatch(
        /native-notices\.txt|virtual:frontend-notices|LICENSE\?raw/u
      );
    }
  });
});
