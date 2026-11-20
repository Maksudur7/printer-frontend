export const env = {
  API_URL: (() => {
    const url = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
    return url.replace(/\/+$/, '');
  })(),
};
