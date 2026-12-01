#!/usr/bin/env node
/**
 * Download homr-web ONNX models into public/models/<sha256>/<file>
 * for same-origin serving (GitHub Pages / Vite). Skips OCR + tab models
 * when CHOIR_SIGHT_OMR_MINIMAL=1 (score read uses ocr:false).
 */
import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outRoot = join(root, 'public', 'models')
const minimal = process.env.CHOIR_SIGHT_OMR_MINIMAL === '1'

/** Paths from homr-web README / manifest (sha256/filename). */
const ALL = [
  // WebGPU fp16
  ['60f495496cb41473c0521d0811d8f44b9d5cff892d287974a8aebb3eaee2fa83', 'segnet_308-3296ccd40960f90ca6ab9c035cca945675d30a0f_fp16.onnx', 'homr-fp16'],
  ['9db62d5a6a13c8df2df321af3bcf72c7f81a95d4f876d4f0c202b28f8658087e', 'encoder_pytorch_model_396-f6feedb42ff90087d898b0941a55d040fa6b2903_fp16.onnx', 'homr-fp16'],
  // WASM fp32
  ['6ed36640db4ef5d223098b6d5efe4eda97c66b24a2c72faab8a018c749003a8d', 'segnet_308-3296ccd40960f90ca6ab9c035cca945675d30a0f.onnx', 'homr-zip'],
  ['4c16df852b3789f2676b0d49f0545dab0740e4005f7b472c5252add642f5d5eb', 'encoder_pytorch_model_396-f6feedb42ff90087d898b0941a55d040fa6b2903.onnx', 'homr-zip'],
  // Shared decoder
  ['3e10fd5ae52d0b86792721922fcd954c283a7ed365de7446425bdabe38f3e57d', 'decoder_pytorch_model_396-f6feedb42ff90087d898b0941a55d040fa6b2903.onnx', 'homr-zip'],
  // WebGPU decoder re-export
  ['253172b02c50883e3f41beb6e842cf707596de8b2f7497a52ed7a01b3f76a27a', 'decoder_pytorch_model_396-f6feedb42ff90087d898b0941a55d040fa6b2903_web_fp16.onnx', 'homr-web-release'],
]

const OCR = [
  ['090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f', 'PP-OCRv6_det_small.onnx', 'rapidocr'],
  ['e47acedf663230f8863ff1ab0e64dd2d82b838fceb5957146dab185a89d6215c', 'ch_ppocr_mobile_v2.0_cls_mobile.onnx', 'rapidocr'],
  ['6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884', 'PP-OCRv6_rec_small.onnx', 'rapidocr'],
  ['037fac028e121b4d133e5f6bcd1099a1914eomegae68ed90f7d3e1bb94d5bdcda3', 'tab-digits-037fac028e12.onnx', 'homr-web-release'],
]

const HOMR = 'https://github.com/liebharc/homr/releases/download/onnx_checkpoints'
const HOMR_WEB = 'https://github.com/jymen/homr-web/releases/download/models-homr0.7.0'
const RAPIDOCR = 'https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/v3.9.2/onnx'

function sha256File(path) {
  const h = createHash('sha256')
  h.update(readFileSync(path))
  return h.digest('hex')
}

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok) throw new Error(`GET ${url} → ${res.status}`)
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest))
}

async function ensure(hash, file, kind) {
  const dir = join(outRoot, hash)
  const dest = join(dir, file)
  mkdirSync(dir, { recursive: true })
  if (existsSync(dest) && sha256File(dest) === hash) {
    console.log(`ok       ${file}`)
    return
  }
  // Prefer local symlink sources from a prior probe checkout.
  const localCandidates = [
    join('/tmp/homr-web-src/models', file),
    join('/tmp/omr-probe/public/models', hash, file),
  ]
  for (const local of localCandidates) {
    if (existsSync(local) && sha256File(local) === hash) {
      const { copyFileSync } = await import('node:fs')
      copyFileSync(local, dest)
      console.log(`copied   ${file}`)
      return
    }
  }

  console.log(`fetching ${file}…`)
  const scratch = join(dir, `.${file}.part`)
  if (kind === 'homr-zip') {
    const zipUrl = `${HOMR}/${file.replace(/\.onnx$/, '')}.zip`
    const zipPath = join(dir, `.tmp.zip`)
    await download(zipUrl, zipPath)
    const { execFileSync } = await import('node:child_process')
    execFileSync('unzip', ['-o', '-j', zipPath, file, '-d', dir], { stdio: 'pipe' })
    const { unlinkSync, renameSync } = await import('node:fs')
    unlinkSync(zipPath)
    if (existsSync(join(dir, file)) && join(dir, file) !== dest) {
      /* unzip wrote to dest already when -d dir */
    }
  } else if (kind === 'homr-fp16') {
    await download(`${HOMR}/${file}`, scratch)
    const { renameSync } = await import('node:fs')
    renameSync(scratch, dest)
  } else if (kind === 'homr-web-release') {
    await download(`${HOMR_WEB}/${file}`, scratch)
    const { renameSync } = await import('node:fs')
    renameSync(scratch, dest)
  } else if (kind === 'rapidocr') {
    const sub =
      file.includes('det') ? `PP-OCRv6/det/${file}` :
      file.includes('rec') ? `PP-OCRv6/rec/${file}` :
      `PP-OCRv4/cls/${file}`
    await download(`${RAPIDOCR}/${sub}`, scratch)
    const { renameSync } = await import('node:fs')
    renameSync(scratch, dest)
  }

  if (!existsSync(dest) || sha256File(dest) !== hash) {
    throw new Error(`Hash mismatch or missing for ${file}`)
  }
  console.log(`wrote    ${file}`)
}

mkdirSync(outRoot, { recursive: true })
const list = minimal ? ALL : [...ALL, ...OCR]
for (const row of list) {
  await ensure(row[0], row[1], row[2])
}
console.log(`Done → ${outRoot}`)
