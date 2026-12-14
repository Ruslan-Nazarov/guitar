# Движок учебника и интерактивные модели

Этот раздел служит техническим стендом для проверки всех возможностей движка: Markdown, JSON-пресетов, программного SVG, математических формул и девяти переиспользуемых интерактивных моделей.

> [!NOTE] Исходные три раздела учебника не были подменены: доступ к указанному Google-документу закрыт (HTTP 401), поэтому в разделах 1–3 оставлены чистые заготовки для вставки авторского текста в формате `.md` и `.json`.

## Формулы и программная графика

Движок отображает встроенные формулы, например соотношение полутонов в равномерной темперации $f_n = f_0 \cdot 2^{\frac{n}{12}}$, и выносные уравнения:

$$f_n = \frac{n}{2L}\sqrt{\frac{T}{\mu}}$$

Программный векторный чертёж (SVG без внешних файлов):

```svg
<svg viewBox="0 0 640 120" width="640" height="120" role="img" aria-label="Схема делителя струны">
  <rect x="20" y="20" width="600" height="80" rx="12" fill="none" stroke="var(--border)" stroke-width="2"/>
  <line x1="60" y1="60" x2="580" y2="60" stroke="var(--accent)" stroke-width="3"/>
  <circle cx="60" cy="60" r="6" fill="var(--text)"/>
  <circle cx="320" cy="60" r="6" fill="var(--accent-2)"/>
  <circle cx="580" cy="60" r="6" fill="var(--text)"/>
  <text x="190" y="45" text-anchor="middle" fill="var(--text-muted)" font-size="13">L / 2</text>
  <text x="450" y="45" text-anchor="middle" fill="var(--text-muted)" font-size="13">L / 2</text>
  <text x="320" y="88" text-anchor="middle" fill="var(--accent-2)" font-size="12">Узел 2-й гармоники (12-й лад)</text>
</svg>
```

## 1. Гриф (`fretboard`)

```model:fretboard
{
  "preset": "am-chord-fretboard"
}
```

## 2. Колебания струны (`string-vibration`)

```model:string-vibration
{
  "mode": 2,
  "baseFreq": 110
}
```

## 3. Звуковые волны (`sound-waves`)

```model:sound-waves
{
  "freq": 220,
  "amp": 0.7
}
```

## 4. Гармоники (`harmonics`)

```model:harmonics
{
  "preset": "guitar-harmonics"
}
```

## 5. Спектры (`spectrum`)

```model:spectrum
{}
```

## 6. Интервалы (`intervals`)

```model:intervals
{
  "baseFreq": 220
}
```

## 7. Аккорды (`chords`)

```model:chords
{}
```

## 8. Ритм (`rhythm`)

```model:rhythm
{
  "steps": 8,
  "bpm": 96,
  "pattern": [1, 0, 1, 1, 0, 1, 1, 0]
}
```

## 9. Метроном (`metronome`)

```model:metronome
{
  "bpm": 92,
  "beats": 4
}
```
