import fs from 'node:fs'
export function entry(logins) {
  const buttons = Object.entries({ demo: '日常研究所', blank: '空白团队' })
    .map(
      ([team, name]) =>
        '<h2>' +
        name +
        '</h2>' +
        Object.entries(logins[team])
          .map(
            ([user, key], i) =>
              '<button data-key="' +
              key +
              '">' +
              user +
              ' · ' +
              ['负责人', '运营', '制作', '审核人', '运营', '只读'][i] +
              '</button>',
          )
          .join(''),
    )
    .join('')
  fs.writeFileSync(
    '.local/进入拾光.html',
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>拾光 · 选择身份</title><style>body{background:#f6f7fb;color:#202942;font:15px system-ui;margin:10vh auto;max-width:640px;padding:32px}h1{color:#5751d8}button{border:1px solid #deddee;border-radius:10px;background:white;margin:5px;padding:14px 22px;cursor:pointer;font-size:15px}button:hover{color:white;background:#5751d8}</style><h1>拾光　STUDIO</h1><p>本机专用 · 请选择身份。此文件含本地访问凭据，请勿分享。</p>' +
      buttons +
      '<script>for(let b of document.querySelectorAll("button"))b.onclick=()=>location.replace("http://127.0.0.1:4317/#login/"+b.dataset.key)</script></html>',
    { mode: 0o600 },
  )
}
