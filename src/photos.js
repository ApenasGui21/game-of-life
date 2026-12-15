const photoLimit = 300 * 1024;

async function photoTransaction(mode, operation) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('game-of-life:photos:' + location.pathname.replace(/index\.html$/, ''), 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photos');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('photos', mode);
      const request = operation(transaction.objectStore('photos'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export const readPhoto = id => photoTransaction('readonly', store => store.get(id));
export const putPhoto = (id, blob) => photoTransaction('readwrite', store => store.put(blob, id));
export const removePhoto = id => photoTransaction('readwrite', store => store.delete(id));

export async function compressPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try { await image.decode(); }
    catch { throw new Error('Não foi possível abrir essa foto. Tente uma imagem JPEG, PNG ou WebP.'); }
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    for (const edge of [1400, 1100, 800, 560]) {
      const scale = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .8));
      if (blob?.size <= photoLimit) return blob;
    }
    throw new Error('Não foi possível comprimir essa foto.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function encodePhoto(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function decodePhoto(encoded) {
  if (typeof encoded !== 'string' || encoded.length > photoLimit * 4 / 3 + 4) throw new Error('Foto inválida no backup.');
  const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
  if (bytes.length > photoLimit || bytes[0] !== 255 || bytes[1] !== 216) throw new Error('Foto inválida no backup.');
  return new Blob([bytes], { type: 'image/jpeg' });
}
