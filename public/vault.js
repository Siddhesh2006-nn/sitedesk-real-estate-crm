const isPDF = (f) =>
  /brochure|application\/pdf/i.test(f.type) ||
  /\.pdf(?:\?|$)/i.test(f.path || f.url || f.label);
let current;
function clearPreview() {
  current?.abort();
  current = null;
}
async function fileData(f, client) {
  if (f.path) {
    const { data, error } = await client.storage
      .from("re-media")
      .download(f.path);
    if (error || !data)
      throw Error(
        "Private file unavailable. Check your session and Storage permissions.",
      );
    return data;
  }
  if (!f.url) throw Error("No file has been uploaded for this record.");
  const response = await fetch(f.url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok)
    throw Error("File unavailable (HTTP " + response.status + ").");
  return response.blob();
}
async function download(f, client) {
  const blob = await fileData(f, client);
  const link = document.createElement("a");
  const ext = isPDF(f)
    ? "pdf"
    : (blob.type.split("/")[1] || "bin").split(";")[0];
  let label = f.label
    .replace(/[\\/:*?"<>|]/g, "-")
    .trim()
    .slice(0, 140);
  if (
    !label.toLowerCase().endsWith("." + ext) &&
    !/\.(jpe?g|png|ogg|mp3|webp)$/i.test(label)
  )
    label += "." + ext;
  link.download = label;
  link.href = URL.createObjectURL(blob);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
async function pdfPreview(host, blob, signal) {
  const pdfjs = await import("/pdf.mjs");
  if (signal.aborted) return;
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
  const task = pdfjs.getDocument({
    data: new Uint8Array(await blob.arrayBuffer()),
    isEvalSupported: false,
    useWasm: false,
    standardFontDataUrl: "/pdf-resources/standard_fonts/",
    cMapUrl: "/pdf-resources/cmaps/",
    cMapPacked: true,
    wasmUrl: "/pdf-resources/wasm/",
  });
  signal.addEventListener("abort", () => task.destroy().catch(() => {}), {
    once: true,
  });
  const doc = await task.promise;
  if (signal.aborted) return;
  const controls = document.createElement("div");
  controls.className = "toolbar reader";
  controls.innerHTML =
    '<button class="btn" type="button">‹ Previous</button><b aria-live="polite"></b><button class="btn" type="button">Next ›</button><button class="btn" type="button">Expand</button>';
  const [prev, next, zoom] = controls.querySelectorAll("button");
  const label = controls.querySelector("b");
  const canvas = document.createElement("canvas");
  canvas.className = "pdf-page";
  host.replaceChildren(controls, canvas);
  let pageNo = 1;
  async function paint(n) {
    prev.disabled = next.disabled = true;
    try {
      const page = await doc.getPage(n);
      if (signal.aborted) return;
      const v = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(1600 / v.width, 2000 / v.height, 3),
      });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({
        canvas,
        canvasContext: canvas.getContext("2d"),
        viewport,
      }).promise;
      pageNo = n;
      label.textContent = `Page ${n} of ${doc.numPages}`;
      canvas.setAttribute("aria-label", label.textContent);
    } catch (e) {
      if (!signal.aborted)
        label.textContent =
          "Cannot render this page. Download the PDF to view it.";
    } finally {
      prev.disabled = pageNo <= 1;
      next.disabled = pageNo >= doc.numPages;
    }
  }
  prev.onclick = () => paint(pageNo - 1);
  next.onclick = () => paint(pageNo + 1);
  zoom.onclick = () => {
    zoom.textContent = host.classList.toggle("wide") ? "Fit" : "Expand";
  };
  await paint(1);
}
async function preview(host, f, client) {
  clearPreview();
  const controller = (current = new AbortController()),
    signal = controller.signal;
  host.textContent = "Loading preview…";
  try {
    if (!f) throw Error();
    if (isPDF(f)) {
      await pdfPreview(host, await fileData(f, client), signal);
      return;
    }
    const audio = /audio/.test(f.type);
    const src = f.demoURL || URL.createObjectURL(await fileData(f, client));
    if (signal.aborted) {
      if (!f.demoURL) URL.revokeObjectURL(src);
      return;
    }
    if (!f.demoURL)
      signal.addEventListener("abort", () => URL.revokeObjectURL(src), {
        once: true,
      });
    const el = document.createElement(audio ? "audio" : "img");
    el.className = "media-image";
    el.controls = true;
    el.alt = f.label;
    el.referrerPolicy = "no-referrer";
    el.onerror = () => {
      if (!signal.aborted)
        host.textContent = "The source file cannot be displayed.";
    };
    el.src = src;
    host.replaceChildren(el);
    if (!audio) el.onclick = () => host.classList.toggle("wide");
  } catch {
    if (!signal.aborted)
      host.textContent =
        "Preview unavailable. Check the source file or download a copy.";
  }
}
async function validateUploads(files) {
  for (const file of files) {
    if (file.size > 10485760 || !file.size)
      throw Error("Each file must be between 1 byte and 10 MB.");
    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const signature = {
      "image/png": [137, 80, 78, 71, 13, 10, 26, 10],
      "image/jpeg": [255, 216, 255],
      "application/pdf": [37, 80, 68, 70, 45],
    }[file.type];
    if (!signature || !signature.every((b, i) => header[i] === b))
      throw Error("Choose a valid PNG, JPEG or PDF. Check " + file.name);
  }
}

export { preview, download, isPDF, validateUploads, clearPreview };
