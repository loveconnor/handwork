import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFile, mkdir, chmod } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const targets = { 'darwin-arm64': 'aarch64-apple-darwin', 'darwin-x64': 'x86_64-apple-darwin', 'win32-x64': 'x86_64-pc-windows-msvc', 'win32-arm64': 'aarch64-pc-windows-msvc', 'linux-x64': 'x86_64-unknown-linux-gnu', 'linux-arm64': 'aarch64-unknown-linux-gnu' };
export async function stageMobile(target = { platform: process.platform, arch: process.arch }) {
  const triple = targets[`${target.platform}-${target.arch}`]; if (!triple) throw new Error('Unsupported mobile transport target');
  const filename = `handwork-mobile-host${target.platform === 'win32' ? '.exe' : ''}`;
  console.log(`Building mobile transport for ${triple}`);
  const runCargo = promisify(execFile);
  const args = ['build', '--release', '--locked', '-p', 'handwork-mobile-link', '--bin', 'handwork-mobile-host', '--features', 'desktop-host', '--target', triple];
  const options = { cwd: root, maxBuffer: 8 * 1024 * 1024 };
  try {
    await runCargo('cargo', args, options);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const cargoHome = process.env.CARGO_HOME || path.join(homedir(), '.cargo');
    const cargo = path.resolve(root, cargoHome, 'bin', process.platform === 'win32' ? 'cargo.exe' : 'cargo');
    try {
      await runCargo(cargo, args, options);
    } catch (fallbackError) {
      if (fallbackError.code !== 'ENOENT') throw fallbackError;
      throw new Error(`Cargo is required to build the mobile transport. Install Rust with rustup or add Cargo to PATH. Also checked ${cargo}.`, { cause: fallbackError });
    }
  }
  const folder = path.join(root, 'resources', `${target.platform === 'darwin' ? 'mac' : target.platform === 'win32' ? 'win' : target.platform}-${target.arch}`, 'mobile');
  await mkdir(folder, { recursive: true });
  await copyFile(path.join(root, 'target', triple, 'release', filename), path.join(folder, filename));
  await chmod(path.join(folder, filename), 0o755);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await stageMobile();
