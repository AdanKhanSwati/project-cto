// Only this separate Worker can write results. Candidate responses are data.
export default {
  async test(_, env) {
    const rows = [];
    for (const input of env.INPUTS) {
      const response = await env.TARGET.fetch('https://candidate.invalid/', {
        method: 'POST', redirect: 'manual', body: JSON.stringify(input),
      });
      if (response.status !== 200 || !response.body) throw Error('Missing response');
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8', { fatal: true });
      let bytes = 0, data = '';
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 4096) throw Error('Oversized response');
        data += decoder.decode(value, {stream: true});
      }
      rows.push(JSON.parse(data + decoder.decode()));
    }
    const result = await env.OUT.fetch('https://output.invalid/result.json', {
      method: 'PUT', body: JSON.stringify(rows),
    });
    if (!result.ok) throw Error('Result unavailable');
  },
};
