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

  it("links both guides and names the matching source archive in each stable version", async () => {
    const { version } = JSON.parse(await readText("../../package.json")) as { version: string };
    for (const [guide, translation] of [
      ["README.md", "README-CN.md"],
      ["README-CN.md", "README.md"],
    ]) {
      const text = await readText(`../../${guide}`);
      expect(text).toContain(`](${translation})`);
      if (!version.includes("-")) {
        expect(text).toContain(`ssahdrify_v${version}_source.tar.gz`);
        expect(text).toContain(`ssahdrify-v${version}-source`);
      }
    }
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

  it("lazy-loads the offline license modal so bundled notices stay out of the startup chunk", async () => {
    const appSource = await readText("../App.tsx");
    const mainSource = await readText("../main.tsx");

    expect(appSource).toMatch(/import\(\s*["']\.\/AboutLicensesModal["']\s*\)/u);
    expect(appSource).not.toMatch(
      /^\s*import\s+[\s\S]*?from\s+["'](?:\.\/AboutLicensesModal|\.\/lib\/license-notices|virtual:frontend-notices)["']/mu
    );
    expect(mainSource).not.toMatch(/AboutLicensesModal|license-notices|virtual:frontend-notices/u);
  });
});
