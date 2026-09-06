// electron-builder 25 needs a custom signer for a local ad hoc build.
// Keep its Electron entitlements and hardened runtime on every nested binary.
import { signAsync } from '@electron/osx-sign'

export default async function signMac(options) {
  await signAsync({
    ...options,
    identity: '-',
    identityValidation: false,
    preAutoEntitlements: false,
    preEmbedProvisioningProfile: false,
    optionsForFile: (file) => ({ ...options.optionsForFile(file), timestamp: 'none' }),
  })
}
