export default async function(request) {
  const json = (data, status = 200) =>
    Response.json(data, { status });

  if (request.method !== 'POST')
    return json({ error: 'POST gerekli' }, 405);

  const {
    CF_ACCOUNT_ID,
    CF_API_TOKEN,
    CLOUDFLARE_BACKUP_ACCOUNT_ID,
    CLOUDFLARE_BACKUP_API_TOKEN
  } = process.env;

  if (!CF_ACCOUNT_ID || !CF_API_TOKEN)
    return json({ error: 'Ana API ayarları eksik.' }, 503);

  try {
    const { prompt } = await request.json();

    if (
      typeof prompt !== 'string' ||
      !prompt.trim() ||
      prompt.length > 4000
    )
      return json({ error: 'Geçersiz prompt' }, 400);

    async function generate(accountId, token) {
      const form = new FormData();

      form.append('prompt', prompt.trim());
      form.append('width', '1280');
      form.append('height', '720');

      return fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: form
        }
      );
    }

    let response = await generate(
      CF_ACCOUNT_ID,
      CF_API_TOKEN
    );

    let provider = 'primary';

    if (
      response.status === 429 &&
      CLOUDFLARE_BACKUP_ACCOUNT_ID &&
      CLOUDFLARE_BACKUP_API_TOKEN
    ) {
      await response.body?.cancel();

      response = await generate(
        CLOUDFLARE_BACKUP_ACCOUNT_ID,
        CLOUDFLARE_BACKUP_API_TOKEN
      );

      provider = 'backup';
    }

    const type =
      response.headers.get('content-type') || '';

    if (response.ok && type.startsWith('image/')) {
      return json({
        image: `data:${type.split(';')[0]};base64,${Buffer.from(
          await response.arrayBuffer()
        ).toString('base64')}`,
        provider
      });
    }

    const data = await response.json();

    if (!response.ok || data.success === false) {
      return json({
        error: `Cloudflare ${response.status}: ${
          data.errors?.map(e => e.message).join('; ') ||
          'Üretim başarısız'
        }`
      }, response.status === 429 ? 429 : 502);
    }

    const image = data.result?.image;

    if (typeof image !== 'string' || !image)
      return json({
        error: 'Cloudflare görsel döndürmedi.'
      }, 502);

    return json({
      image: image.startsWith('data:')
        ? image
        : 'data:image/jpeg;base64,' + image,
      provider
    });

  } catch (error) {
    let message = String(error.message || error);

    for (const token of [
      CF_API_TOKEN,
      CLOUDFLARE_BACKUP_API_TOKEN
    ]) {
      if (token)
        message = message.split(token).join('[gizli]');
    }

    return json({ error: message }, 502);
  }
}
