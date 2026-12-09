<#
  Slices a 2x2 chroma-key object sprite sheet (1024x1024) into up to 4
  cleanly matted, despilled, tightly cropped transparent PNG item sprites.

  Usage:
    pwsh -File scripts/slice-object-sheet.ps1 -InputPath sheet.jpg -Outputs "a.png,b.png,c.png,d.png" [-MaxSize 384]
#>
param(
  [Parameter(Mandatory = $true)][string]$InputPath,
  [Parameter(Mandatory = $true)][string]$Outputs,
  [int]$MaxSize = 384
)

Add-Type -AssemblyName System.Drawing

$code = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class ObjectSheetSlicer {
  public static void Slice(string srcPath, string[] dstPaths, int maxSize) {
    using (var srcImg = Image.FromFile(srcPath))
    using (var fullBmp = new Bitmap(srcImg.Width, srcImg.Height, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(fullBmp)) {
        g.DrawImage(srcImg, 0, 0, srcImg.Width, srcImg.Height);
      }

      int fw = fullBmp.Width;
      int fh = fullBmp.Height;
      int hw = fw / 2;
      int hh = fh / 2;

      // Detect global sheet background color from 4 outer sheet corners + center
      int[,] samples = new int[,] { {3,3}, {fw-4,3}, {3,fh-4}, {fw-4,fh-4}, {hw,hh} };
      long bgR = 0, bgG = 0, bgB = 0;
      for (int s = 0; s < 5; s++) {
        Color c = fullBmp.GetPixel(samples[s,0], samples[s,1]);
        bgR += c.R; bgG += c.G; bgB += c.B;
      }
      bgR /= 5; bgG /= 5; bgB /= 5;
      bool isGreenBg = (bgG > 110 && bgG - Math.Max(bgR, bgB) > 35);
      bool isMagentaBg = (!isGreenBg && bgR > 130 && bgB > 130 && Math.Min(bgR, bgB) - bgG > 40);

      Rectangle[] quads = new Rectangle[] {
        new Rectangle(0,  0,  hw, hh),
        new Rectangle(hw, 0,  fw - hw, hh),
        new Rectangle(0,  hh, hw, fh - hh),
        new Rectangle(hw, hh, fw - hw, fh - hh)
      };

      for (int qIdx = 0; qIdx < Math.Min(4, dstPaths.Length); qIdx++) {
        string dst = dstPaths[qIdx];
        if (string.IsNullOrWhiteSpace(dst)) continue;
        Rectangle qr = quads[qIdx];
        using (var qBmp = fullBmp.Clone(qr, PixelFormat.Format32bppArgb)) {
          CutoutQuadrant(qBmp, dst, maxSize, isGreenBg, isMagentaBg, (int)bgR, (int)bgG, (int)bgB);
        }
      }
    }
  }

  private static void CutoutQuadrant(Bitmap bmp, string dstPath, int maxSize, bool isGreenBg, bool isMagentaBg, int bgR, int bgG, int bgB) {
    int w = bmp.Width;
    int h = bmp.Height;
    var rect = new Rectangle(0, 0, w, h);
    var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
    byte[] buf = new byte[Math.Abs(data.Stride) * h];
    Marshal.Copy(data.Scan0, buf, 0, buf.Length);
    int stride = data.Stride;

    byte[] bgMask = new byte[w * h];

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
        int dr = r - bgR, dg = g - bgG, db = b - bgB;
        return (dr*dr + dg*dg + db*db) < 2800;
      }
    };

    // 1. Flood-fill background from all 4 edges of the quadrant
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
        int np = ny * w + nx;
        if (bgMask[np] == 0 && isBgCandidate(nx, ny)) {
          bgMask[np] = 1;
          q[tail++] = np;
        }
      }
    }

    // 2. Also remove interior pure-chroma holes (e.g., inside rings, handles, keys, chains)
    for (int y = 1; y < h - 1; y++) {
      for (int x = 1; x < w - 1; x++) {
        int p = y * w + x;
        if (bgMask[p] == 1) continue;
        int idx = y * stride + x * 4;
        int b = buf[idx], g = buf[idx+1], r = buf[idx+2];
        if (isGreenBg && g > 140 && (g - Math.Max(r, b)) > 65) {
          bgMask[p] = 1;
        } else if (isMagentaBg && Math.Min(r, b) > 155 && (Math.Min(r, b) - g) > 75 && Math.Abs(r - b) < 55) {
          bgMask[p] = 1;
        }
      }
    }

    // 3. Apply alpha + edge feathering + chroma despill
    int minX = w, minY = h, maxX = -1, maxY = -1;
    for (int y = 0; y < h; y++) {
      for (int x = 0; x < w; x++) {
        int p = y * w + x;
        int idx = y * stride + x * 4;
        if (bgMask[p] == 1) {
          buf[idx] = 0; buf[idx+1] = 0; buf[idx+2] = 0; buf[idx+3] = 0;
          continue;
        }

        int b = buf[idx], g = buf[idx+1], r = buf[idx+2];
        int bgNeighbors = 0;
        for (int ny = Math.Max(0, y - 1); ny <= Math.Min(h - 1, y + 1); ny++) {
          for (int nx = Math.Max(0, x - 1); nx <= Math.Min(w - 1, x + 1); nx++) {
            if (bgMask[ny * w + nx] == 1) bgNeighbors++;
          }
        }

        int alpha = 255;
        if (isGreenBg) {
          int maxRB = Math.Max(r, b);
          int excess = g - maxRB;
          if (bgNeighbors > 0) {
            if (excess > 6) {
              g = maxRB + (excess / 5);
              buf[idx+1] = (byte)Math.Min(255, g);
            }
            if (excess > 14) alpha = Math.Max(0, 255 - excess * 5);
            else if (bgNeighbors >= 5) alpha = 155;
            else if (bgNeighbors >= 3) alpha = 210;
          } else if (excess > 24 && g > 105) {
            buf[idx+1] = (byte)(maxRB + 8);
          }
        } else if (isMagentaBg) {
          int minRB = Math.Min(r, b);
          int excess = minRB - g;
          if (bgNeighbors > 0) {
            if (excess > 8 && Math.Abs(r - b) < 75) {
              int avg = (g + Math.Max(r, b)) / 2;
              buf[idx+2] = (byte)Math.Min(r, avg + 12);
              buf[idx]   = (byte)Math.Min(b, avg + 12);
            }
            if (excess > 16) alpha = Math.Max(0, 255 - excess * 4);
            else if (bgNeighbors >= 5) alpha = 155;
            else if (bgNeighbors >= 3) alpha = 210;
          }
        }

        buf[idx+3] = (byte)alpha;
        if (alpha > 20) {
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

    int pad = 6;
    int cx = Math.Max(0, minX - pad);
    int cy = Math.Max(0, minY - pad);
    int cw = Math.Min(w - cx, (maxX - minX + 1) + pad * 2);
    int ch = Math.Min(h - cy, (maxY - minY + 1) + pad * 2);

    int outW = cw, outH = ch;
    if (maxSize > 0 && (cw > maxSize || ch > maxSize)) {
      double scale = Math.Min((double)maxSize / cw, (double)maxSize / ch);
      outW = Math.Max(1, (int)Math.Round(cw * scale));
      outH = Math.Max(1, (int)Math.Round(ch * scale));
    }

    string dir = System.IO.Path.GetDirectoryName(dstPath);
    if (!string.IsNullOrEmpty(dir)) System.IO.Directory.CreateDirectory(dir);

    using (var cropped = new Bitmap(outW, outH, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(cropped)) {
        g.CompositingMode = CompositingMode.SourceCopy;
        g.CompositingQuality = CompositingQuality.HighQuality;
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.SmoothingMode = SmoothingMode.HighQuality;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        g.Clear(Color.Transparent);
        g.DrawImage(bmp, new Rectangle(0, 0, outW, outH), new Rectangle(cx, cy, cw, ch), GraphicsUnit.Pixel);
      }
      cropped.Save(dstPath, ImageFormat.Png);
    }
    Console.WriteLine("Sliced: " + dstPath + " (" + outW + "x" + outH + ")");
  }
}
"@

$null = [System.Drawing.Bitmap]::new(1, 1)
$refs = [AppDomain]::CurrentDomain.GetAssemblies() |
  Where-Object { -not $_.IsDynamic -and $_.Location -and ($_.GetName().Name -match '^(System\.Drawing|System\.Private\.Windows|System\.Collections|System\.Console|System\.Runtime)') } |
  Select-Object -ExpandProperty Location -Unique
Add-Type -TypeDefinition $code -ReferencedAssemblies $refs
$absSrc = (Resolve-Path $InputPath).Path
$outArr = $Outputs.Split(',') | ForEach-Object {
  $p = $_.Trim()
  if ($p) { [System.IO.Path]::GetFullPath($p) } else { "" }
}
[ObjectSheetSlicer]::Slice($absSrc, [string[]]$outArr, $MaxSize)
