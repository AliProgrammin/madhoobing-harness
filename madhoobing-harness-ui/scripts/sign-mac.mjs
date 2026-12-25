// A certificate keeps the app's privacy identity stable across local builds.
// Keep its Electron entitlements and hardened runtime on every nested binary.
import { signAsync } from '@electron/osx-sign'
import path from 'node:path'

// These exact local builds still own running herdr descendants. Accepting their
// immutable hashes permits testing one privacy grant across both session ancestries.
const legacyBuilds = ['b5102e471f7fb958dc626bb1f5f3deaff22678e0', 'e935b3e5e06e2c462e4de5a843e45ab56a52d7f2']

export default async function signMac(options) {
  const identity = process.env.HARNESS_SIGN_IDENTITY || '71C6D779AB20622894E4659D72AB96C30EE33A1C'
  if (identity === '-') throw new Error('Harness needs a stable signing certificate; ad hoc signing resets macOS privacy access.')
  if (!/^[a-f0-9]{40}$/i.test(identity)) throw new Error('HARNESS_SIGN_IDENTITY must be the SHA-1 fingerprint of a code-signing certificate in Keychain.')
  const requirement = `=designated => identifier "dev.madhoob.harness" and (certificate leaf = H"${identity}" or ${legacyBuilds.map(hash => `cdhash H"${hash}"`).join(' or ')})`
  await signAsync({
    ...options,
    identity,
    identityValidation: false,
    preAutoEntitlements: false,
    preEmbedProvisioningProfile: false,
    optionsForFile: (file) => ({
      ...options.optionsForFile(file), timestamp: 'none',
      ...(path.resolve(file) === path.resolve(options.app) ? { requirements: requirement } : {}),
    }),
  })
}
