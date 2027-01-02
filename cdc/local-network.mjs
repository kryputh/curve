export function localNetworkURL() {
  const port = process.env.CURVE_LOCAL_PORT ?? '8000';
  if (!/^[1-9][0-9]{0,4}$/.test(port) || Number(port) > 65535)
    throw Error('CURVE_LOCAL_PORT must be an integer from 1 to 65535.');
  return 'http://127.0.0.1:' + port;
}
