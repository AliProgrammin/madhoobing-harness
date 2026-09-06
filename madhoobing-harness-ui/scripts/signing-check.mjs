import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import signMac from './sign-mac.mjs'

const app = path.resolve('dist/mac-arm64/Harness.app')
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-signing-'))
const changed = path.join(scratch, 'Harness.app')
const requirement = (target) => execFileSync('codesign', ['-d', '-r-', target], {encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
try {
  execFileSync('codesign', ['--verify','--deep','--strict',app])
  const before = requirement(app)
  assert.match(before, /identifier "dev\.madhoob\.harness"/)
  assert.match(before, /certificate/)
  assert.doesNotMatch(before, /^#?\s*designated => cdhash/)
  execFileSync('ditto', [app, changed])
  await fs.writeFile(path.join(changed,'Contents/Resources/signing-check.txt'), 'Changed build contents\n')
  await signMac({app:changed,platform:'darwin',optionsForFile:() => ({
    entitlements:path.resolve('node_modules/app-builder-lib/templates/entitlements.mac.plist'),
    hardenedRuntime:true,
  })})
  assert.equal(requirement(changed),before)
  execFileSync('codesign', ['--verify','--deep','--strict','-R','='+before.replace(/^designated => /,''),changed])
  console.log('PASS changed builds satisfy the same certificate-backed Harness requirement')
  console.log('PASS original and changed bundles pass strict nested signature verification')
  execFileSync('codesign', ['--force','--sign','-','--preserve-metadata=identifier,entitlements,flags,runtime',changed],{stdio:'pipe'})
  assert.throws(() => execFileSync('codesign',['--verify','-R','='+before.replace(/^designated => /,''),changed],{stdio:'pipe'}))
  console.log('PASS an unlisted ad hoc build with the same app identifier is rejected')
  const oldIdentity = process.env.HARNESS_SIGN_IDENTITY
  try {
    process.env.HARNESS_SIGN_IDENTITY = '-'
    await assert.rejects(signMac({}), /stable signing certificate/)
    console.log('PASS ad hoc signing is refused')
  } finally {
    if (oldIdentity === undefined) delete process.env.HARNESS_SIGN_IDENTITY
    else process.env.HARNESS_SIGN_IDENTITY = oldIdentity
  }
} finally {
  await fs.rm(scratch,{recursive:true,force:true})
}
