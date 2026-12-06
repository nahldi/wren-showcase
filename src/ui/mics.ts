                                                                                                                                  








export type MicDevice = { id: string; label: string };

                                                                                               
                                                                                                      
export async function listMics(): Promise<{ mics: MicDevice[]; hidden: boolean }> {
  if (!navigator.mediaDevices?.enumerateDevices) return { mics: [], hidden: false };
  const all = await navigator.mediaDevices.enumerateDevices();
  const inputs = all.filter((d) => d.kind === 'audioinput');
  const hidden = inputs.length > 0 && inputs.every((d) => !d.label);
  const mics = inputs
    .filter((d) => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications')
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}` }));
  return { mics, hidden };
}

                                                                                                   
export async function revealMics(): Promise<void> {
  const st = await navigator.mediaDevices.getUserMedia({ audio: true });
  st.getTracks().forEach((t) => t.stop());
}
