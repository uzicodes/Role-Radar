const APPLY_HASHES = new Set([
  'app',
  'apply',
  'application',
  'apply-form',
  'job-application',
]);

const APPLY_PATH_SUFFIXES = new Set([
  'apply',
  'application',
  'apply-now',
  'apply_now',
  'submit',
]);

function isAutoApplyQueryParam(key: string, value: string): boolean {
  const normalizedKey = key.toLowerCase();
  const normalizedValue = value.toLowerCase();

  if (normalizedKey === 'apply') {
    return ['true', '1', 'yes', 'apply'].includes(normalizedValue);
  }

  return (
    ['mode', 'action', 'step'].includes(normalizedKey) &&
    normalizedValue === 'apply'
  );
}

export function normalizeJobDescriptionUrl(rawUrl: string): string {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return rawUrl;
  }

  if (APPLY_HASHES.has(url.hash.slice(1).toLowerCase())) {
    url.hash = '';
  }

  const hadTrailingSlash = url.pathname.endsWith('/');
  const segments = url.pathname.split('/').filter(Boolean);
  const lastSegment = segments[segments.length - 1]?.toLowerCase();

  if (lastSegment && APPLY_PATH_SUFFIXES.has(lastSegment) && segments.length > 1) {
    segments.pop();
    if (
      lastSegment === 'apply' &&
      segments.length > 1 &&
      segments[segments.length - 1]?.toLowerCase() === 'candidate'
    ) {
      segments.pop();
    }

    url.pathname = `/${segments.join('/')}${hadTrailingSlash && segments.length > 0 ? '/' : ''}`;
  }

  const retainedParams = Array.from(url.searchParams.entries()).filter(
    ([key, value]) => !isAutoApplyQueryParam(key, value),
  );
  url.search = '';
  for (const [key, value] of retainedParams) {
    url.searchParams.append(key, value);
  }

  return url.toString();
}