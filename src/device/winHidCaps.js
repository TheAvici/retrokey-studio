// Windows: bir HID koleksiyonunun yeteneklerini (Windows'un önceden çözdüğü tanımlayıcı)
// SIFIR ERİŞİM hakkıyla açılan tutamaçla okur. Bu tutamaçla cihaza okuma/yazma YAPILAMAZ;
// yalnızca HidD_GetPreparsedData + HidP_GetCaps sorgulanır. Cihaza hiçbir veri gitmez.
import { execFile } from 'node:child_process';

const PS = String.raw`
$ErrorActionPreference = 'Stop'
$src = @"
using System; using System.Runtime.InteropServices; using Microsoft.Win32.SafeHandles;
public static class RkHid {
  [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern SafeFileHandle CreateFile(string n, uint a, uint s, IntPtr sa, uint c, uint f, IntPtr t);
  [DllImport("hid.dll")] public static extern bool HidD_GetPreparsedData(SafeFileHandle h, out IntPtr p);
  [DllImport("hid.dll")] public static extern bool HidD_FreePreparsedData(IntPtr p);
  [StructLayout(LayoutKind.Sequential)] public struct CAPS { public ushort Usage, UsagePage, InLen, OutLen, FeatLen; [MarshalAs(UnmanagedType.ByValArray, SizeConst=17)] public ushort[] R; public ushort NLinkColl, NInBtn, NInVal, NInData, NOutBtn, NOutVal, NOutData, NFeatBtn, NFeatVal, NFeatData; }
  [DllImport("hid.dll")] public static extern int HidP_GetCaps(IntPtr p, out CAPS c);
  [DllImport("hid.dll")] public static extern int HidP_GetValueCaps(int t, [Out] byte[] b, ref ushort n, IntPtr p);
  [DllImport("hid.dll")] public static extern int HidP_GetButtonCaps(int t, [Out] byte[] b, ref ushort n, IntPtr p);
  static string Ids(IntPtr p, int t, ushort nb, ushort nv) {
    var s = new System.Collections.Generic.List<string>();
    if (nb > 0) { var b = new byte[72*nb]; ushort n = nb; HidP_GetButtonCaps(t, b, ref n, p); for (int i=0;i<n;i++){ int o=72*i; s.Add(String.Format("{{\"k\":\"btn\",\"id\":{0},\"up\":{1},\"u\":{2}}}", b[o+2], BitConverter.ToUInt16(b,o), BitConverter.ToUInt16(b,o+56))); } }
    if (nv > 0) { var b = new byte[72*nv]; ushort n = nv; HidP_GetValueCaps(t, b, ref n, p); for (int i=0;i<n;i++){ int o=72*i; s.Add(String.Format("{{\"k\":\"val\",\"id\":{0},\"up\":{1},\"u\":{2},\"bits\":{3},\"count\":{4}}}", b[o+2], BitConverter.ToUInt16(b,o), BitConverter.ToUInt16(b,o+56), BitConverter.ToUInt16(b,o+18), BitConverter.ToUInt16(b,o+20))); } }
    return "[" + String.Join(",", s) + "]";
  }
  public static string Info(string path) {
    // erişim = 0 : ne okuma ne yazma hakkı
    using (var h = CreateFile(path, 0, 3, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
      if (h.IsInvalid) return "{\"error\":\"open failed " + Marshal.GetLastWin32Error() + "\"}";
      IntPtr p; if (!HidD_GetPreparsedData(h, out p)) return "{\"error\":\"no preparsed data\"}";
      try { CAPS c; HidP_GetCaps(p, out c);
        return String.Format("{{\"usagePage\":{0},\"usage\":{1},\"inLen\":{2},\"outLen\":{3},\"featLen\":{4},\"input\":{5},\"output\":{6},\"feature\":{7}}}",
          c.UsagePage, c.Usage, c.InLen, c.OutLen, c.FeatLen, Ids(p,0,c.NInBtn,c.NInVal), Ids(p,1,c.NOutBtn,c.NOutVal), Ids(p,2,c.NFeatBtn,c.NFeatVal));
      } finally { HidD_FreePreparsedData(p); }
    }
  }
}
"@
Add-Type -TypeDefinition $src
[Console]::Out.Write([RkHid]::Info($env:RK_HID_PATH))
`;

const hex = (n, w = 2) => `0x${Number(n).toString(16).toUpperCase().padStart(w, '0')}`;

export function describeCaps(c) {
  const lines = [
    `Koleksiyon: usage page ${hex(c.usagePage, 4)}, usage ${hex(c.usage)}`,
    `Rapor uzunlukları (rapor ID baytı dahil): giriş ${c.inLen}, çıkış ${c.outLen}, feature ${c.featLen}`,
  ];
  for (const kind of ['input', 'output', 'feature']) {
    const ids = [...new Set((c[kind] || []).map((x) => x.id))];
    if (!ids.length) continue;
    lines.push(`${kind.padEnd(7)} rapor ID: ${ids.join(', ')}`);
    for (const x of c[kind]) {
      lines.push(`   ${x.k === 'btn' ? 'düğme' : 'değer'} id=${x.id} page=${hex(x.up, 4)} usage=${hex(x.u)}${x.k === 'val' ? ` ${x.bits}bit×${x.count}` : ''}`);
    }
  }
  return lines.join('\n');
}

/** @returns {Promise<object>} caps nesnesi */
export function readWindowsHidCaps(path) {
  if (process.platform !== 'win32') return Promise.reject(new Error('Yalnızca Windows'));
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS], {
      env: { ...process.env, RK_HID_PATH: path }, windowsHide: true, timeout: 30_000,
    }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`PowerShell hatası: ${stderr || err.message}`.slice(0, 400)));
      try {
        const obj = JSON.parse(stdout.trim());
        if (obj.error) reject(new Error(`Okunamadı: ${obj.error}`)); else resolve(obj);
      } catch { reject(new Error('Beklenmeyen çıktı')); }
    });
  });
}
