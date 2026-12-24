// Ladataan ennen sivun piirtämistä, jotta valittu teema näkyy heti.
try {
  const saved = localStorage.getItem('ajanvaraus-teema');
  if (['timantti', 'titaani', 'kulta'].includes(saved)) document.documentElement.dataset.theme = saved;
} catch { /* selain estää tallennuksen */ }
