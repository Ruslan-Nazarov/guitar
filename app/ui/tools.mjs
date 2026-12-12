import { MusicalAudio } from '../core/audio.mjs';
import { centsBetween, tuning } from '../core/music.mjs';
import { byId, createPulse, element } from './dom.mjs';

export function createTools() {
  const audio = new MusicalAudio();
  const output = byId('tuner-value');
  const select = byId('tuner-target');
  const mic = byId('tuner-mic');
  let timer;
  const pulse = createPulse(byId('tools-pulse'), audio, error => { output.textContent = error; });
  for (const item of tuning) {
    const option = element('option', `${item.string} · ${item.name} · ${item.hz.toFixed(1)} Гц`);
    option.value = item.hz;
    select.append(option);
  }
  select.value = 110;

  async function close() {
    clearInterval(timer);
    await audio.closeMic();
    mic.textContent = 'Включить микрофон';
    output.textContent = 'Микрофон выключен.';
  }

  byId('tuner-tone').onclick = () => audio.tone(Number(select.value)).catch(error => { output.textContent = error.message; });
  mic.onclick = async () => {
    mic.disabled = true;
    try {
      if (audio.stream) {
        await close();
      } else if (await audio.openMic(close)) {
        mic.textContent = 'Выключить микрофон';
        output.textContent = 'Сыграйте одну струну.';
        timer = setInterval(() => {
          const reading = audio.measure();
          if (!reading || reading.hz === null) {
            output.textContent = 'Сыграйте одну струну.';
            return;
          }
          const cents = Math.round(centsBetween(reading.hz, Number(select.value)));
          const difference = cents === 0 ? '0 центов' : `${Math.abs(cents)} центов ${cents < 0 ? 'ниже' : 'выше'} эталона`;
          output.textContent = `${reading.hz.toFixed(1)} Гц · ${difference}`;
        }, 170);
      }
    } catch (error) {
      output.textContent = `Микрофон недоступен. ${error.message}`;
    } finally {
      mic.disabled = false;
    }
  };
  return {
    stop() { pulse.stop(); void close(); },
    openMetronome() { byId('tools-pulse').scrollIntoView(); }
  };
}
