<#
  Chroma-key transparent PNG cutout helper for AberMUD IV NPC Mob Sprites.
  Converts a mob illustration painted on a solid green (#00FF00) backdrop into
  a cleanly matted, despilled, tightly cropped transparent PNG sprite.

  Usage:
    pwsh -File scripts/cutout-mob.ps1 -InputPath <src.jpg|png> -OutputPath <dst.png> [-MaxSize 480]
#>
param(
  [Parameter(Mandatory = $true)][string]$InputPath,
  [Parameter(Mandatory = $true)][string]$OutputPath,
  [int]$MaxSize = 480
)

Add-Type -AssemblyName System.Drawing

$code = @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class MobCutout {
  public static void Process(string srcPath, string dstPath, int maxSize) {
    using (var srcImg = Image.FromFile(srcPath))
    using (var bmp = new Bitmap(srcImg.Width, srcImg.Height, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(bmp)) {
        g.DrawImage(srcImg, 0, 0, srcImg.Width, srcImg.Height);
      }

      int w = bmp.Width;
      int h = bmp.Height;
      var rect = new Rectangle(0, 0, w, h);
      var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
      byte[] buf = new byte[Math.Abs(data.Stride) * h];
      Marshal.Copy(data.Scan0, buf, 0, buf.Length);
      int stride = data.Stride;

      // 1. Detect background color from the 4 corners
      int[,] corners = new int[,] { {2,2}, {w-3,2}, {2,h-3}, {w-3,h-3} };
      long bgR = 0, bgG = 0, bgB = 0;
      for (int c = 0; c < 4; c++) {
        int idx = corners[c,1] * stride + corners[c,0] * 4;
        bgB += buf[idx]; bgG += buf[idx+1]; bgR += buf[idx+2];
      }
      bgR /= 4; bgG /= 4; bgB /= 4;
      bool isGreenBg = (bgG > 110 && bgG - Math.Max(bgR, bgB) > 35);
      bool isMagentaBg = (!isGreenBg && bgR > 130 && bgB > 130 && Math.Min(bgR, bgB) - bgG > 40);

      byte[] bgMask = new byte[w * h]; // 1 = background

      Func<int, int, bool> isBgCandidate = (x, y) => {
        int idx = y * stride + x * 4;
        int b = buf[idx], g = buf[idx+1], r = buf[idx+2];
        if (isGreenBg) {
          int maxRB = Math.Max(r, b);
          int greenExcess = g - maxRB;
          return (g > 85 && greenExcess > 24);
        } else if (isMagentaBg) {
          int minRB = Math.Min(r, b);
          int magExcess = minRB - g;
          return (minRB > 110 && magExcess > 28 && Math.Abs(r - b) < 75);
        } else {
          int dr = r - (int)bgR, dg = g - (int)bgG, db = b - (int)bgB;
          return (dr*dr + dg*dg + db*db) < 2800;
        }
      };

      // 2. Flood-fill background from all 4 image edges (flat array ring queue)
      int[] q = new int[w * h];
      int head = 0, tail = 0;
      for (int x = 0; x < w; x++) {
        if (isBgCandidate(x, 0)) { bgMask[x] = 1; q[tail++] = x; }
        if (isBgCandidate(x, h - 1)) { bgMask[(h - 1) * w + x] = 1; q[tail++] = (h - 1) * w + x; }
      }
      for (int y = 0; y < h; y++) {
        if (bgMask[y * w] == 0 && isBgCandidate(0, y)) { bgMask[y * w] = 1; q[tail++] = y * w; }
        if (bgMask[y * w + (w - 1)] == 0 && isBgCandidate(w - 1, y)) { bgMask[y * w + (w - 1)] = 1; q[tail++] = y * w + (w - 1); }
      }

      int[] dx = { 1, -1, 0, 0 };
      int[] dy = { 0, 0, 1, -1 };
      while (head < tail) {
        int p = q[head++];
        int px = p % w, py = p / w;
        for (int d = 0; d < 4; d++) {
          int nx = px + dx[d], ny = py + dy[d];
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          int ni = ny * w + nx;
          if (bgMask[ni] == 0 && isBgCandidate(nx, ny)) {
            bgMask[ni] = 1;
            q[tail++] = ni;
          }
        }
      }

      // 3. Also punch out obvious enclosed chroma holes (between legs/arms)
      if (isGreenBg || isMagentaBg) {
        for (int y = 0; y < h; y++) {
          for (int x = 0; x < w; x++) {
            int p = y * w + x;
            if (bgMask[p] != 0) continue;
            int idx = y * stride + x * 4;
            int b = buf[idx], g = buf[idx+1], r = buf[idx+2];
            if (isGreenBg && g > 135 && (g - Math.Max(r, b)) > 55) {
              bgMask[p] = 1;
            } else if (isMagentaBg && Math.Min(r, b) > 140 && (Math.Min(r, b) - g) > 65 && Math.Abs(r - b) < 60) {
              bgMask[p] = 1;
            }
          }
        }
      }

      // 4. Compute soft distance (1-2px) from background for anti-aliased fringe & despill
      byte[] nearBg = new byte[w * h];
      for (int y = 1; y < h - 1; y++) {
        for (int x = 1; x < w - 1; x++) {
          int p = y * w + x;
          if (bgMask[p] != 0) continue;
          bool adj = (bgMask[p-1]!=0 || bgMask[p+1]!=0 || bgMask[p-w]!=0 || bgMask[p+w]!=0);
          if (adj) nearBg[p] = 1;
        }
      }
      for (int y = 2; y < h - 2; y++) {
        for (int x = 2; x < w - 2; x++) {
          int p = y * w + x;
          if (bgMask[p] != 0 || nearBg[p] != 0) continue;
          if (nearBg[p-1]==1 || nearBg[p+1]==1 || nearBg[p-w]==1 || nearBg[p+w]==1) nearBg[p] = 2;
        }
      }

      // 5. Apply alpha transparency + green despill
      int minX = w, minY = h, maxX = 0, maxY = 0;
      for (int y = 0; y < h; y++) {
        for (int x = 0; x < w; x++) {
          int p = y * w + x;
          int idx = y * stride + x * 4;
          if (bgMask[p] != 0) {
            buf[idx] = 0; buf[idx+1] = 0; buf[idx+2] = 0; buf[idx+3] = 0;
            continue;
          }

          int b = buf[idx], g = buf[idx+1], r = buf[idx+2];
          int a = 255;

          if (isGreenBg) {
            int maxRB = Math.Max(r, b);
            int excess = g - maxRB;
            if (nearBg[p] == 1) {
              if (excess > 8) {
                a = Math.Max(0, 255 - excess * 6);
                g = maxRB;
              } else {
                a = 215;
              }
            } else if (nearBg[p] == 2 && excess > 6) {
              g = Math.Min(g, maxRB + 4);
              a = Math.Max(140, 255 - excess * 3);
            } else if (excess > 12) {
              // Subtle global green spill suppression on fur edges
              g = maxRB + (excess / 4);
            }
          } else if (isMagentaBg) {
            int minRB = Math.Min(r, b);
            int excess = minRB - g;
            if (nearBg[p] == 1) {
              if (excess > 8) {
                a = Math.Max(0, 255 - excess * 6);
                if (r > g) r = g + (r - g) / 3;
                if (b > g) b = g + (b - g) / 3;
              } else {
                a = 215;
              }
            } else if (nearBg[p] == 2 && excess > 6) {
              if (r > g + 4) r = Math.Min(r, g + (r - g) / 2);
              if (b > g + 4) b = Math.Min(b, g + (b - g) / 2);
              a = Math.Max(140, 255 - excess * 3);
            } else if (excess > 18 && Math.Abs(r - b) < 55) {
              r = g + (r - g) / 2;
              b = g + (b - g) / 2;
            }
          }

          buf[idx] = (byte)b;
          buf[idx+1] = (byte)g;
          buf[idx+2] = (byte)r;
          buf[idx+3] = (byte)a;

          if (a > 24) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }

      Marshal.Copy(buf, 0, data.Scan0, buf.Length);
      bmp.UnlockBits(data);

      if (maxX <= minX || maxY <= minY) {
        minX = 0; minY = 0; maxX = w - 1; maxY = h - 1;
      }

      // 6. Tight crop with 12px margin + high-quality resize to <= maxSize
      int pad = 12;
      int cx0 = Math.Max(0, minX - pad);
      int cy0 = Math.Max(0, minY - pad);
      int cw = Math.Min(w - cx0, (maxX - minX + 1) + pad * 2);
      int ch = Math.Min(h - cy0, (maxY - minY + 1) + pad * 2);

      double scale = Math.Min(1.0, (double)maxSize / Math.Max(cw, ch));
      int outW = Math.Max(1, (int)Math.Round(cw * scale));
      int outH = Math.Max(1, (int)Math.Round(ch * scale));

      using (var outBmp = new Bitmap(outW, outH, PixelFormat.Format32bppArgb)) {
        using (var g = Graphics.FromImage(outBmp)) {
          g.Clear(Color.Transparent);
          g.CompositingQuality = CompositingQuality.HighQuality;
          g.InterpolationMode = InterpolationMode.HighQualityBicubic;
          g.SmoothingMode = SmoothingMode.HighQuality;
          g.DrawImage(bmp, new Rectangle(0, 0, outW, outH), new Rectangle(cx0, cy0, cw, ch), GraphicsUnit.Pixel);
        }
        var dir = System.IO.Path.GetDirectoryName(dstPath);
        if (!string.IsNullOrEmpty(dir)) System.IO.Directory.CreateDirectory(dir);
        outBmp.Save(dstPath, ImageFormat.Png);
        Console.WriteLine("Cutout saved: " + dstPath + " (" + outW + "x" + outH + ", bg=" + bgR + "," + bgG + "," + bgB + ")");
      }
    }
  }
}
"@

# Force-load System.Drawing.Common + System.Private.Windows.* so Add-Type finds every forwarded type on .NET 8/9/10 and 5.1
$null = [System.Drawing.Bitmap]::new(1, 1)
$refs = [AppDomain]::CurrentDomain.GetAssemblies() |
  Where-Object { -not $_.IsDynamic -and $_.Location -and ($_.GetName().Name -match '^(System\.Drawing|System\.Private\.Windows|System\.Collections|System\.Console|System\.Runtime)') } |
  Select-Object -ExpandProperty Location -Unique
Add-Type -TypeDefinition $code -ReferencedAssemblies $refs
[MobCutout]::Process($InputPath, $OutputPath, $MaxSize)
