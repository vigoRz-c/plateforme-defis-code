const challengesEn = {
  'La bonne balise de lien': { title: 'The right link tag', statement: 'Which tag creates a hyperlink?', hint: 'Think of the word "anchor".' },
  'Sélecteur de classe': { title: 'Class selector', statement: 'Which selector targets elements with the class "carte"?' },
  'Somme de deux nombres': { title: 'Sum of two numbers', statement: 'Write a function somme(a, b) that returns a + b.', hint: 'Use return.' },
  'Grille Bootstrap': { title: 'Bootstrap grid', statement: 'How many columns does the Bootstrap grid have?' },
  'Boss Web': { title: 'Web boss', statement: 'Write a function titre(texte) that returns the HTML string "<h1>texte</h1>" with the text in upper case.', hint: 'Use toUpperCase() and a template string.' },
  'Pair ou impair': { title: 'Even or odd', statement: 'Write estPair(n) that returns true if n is even, false otherwise.', hint: 'The % operator gives the remainder of a division.' },
  'Somme d’un tableau': { title: 'Sum of an array', statement: 'Write sommeTableau(t) that returns the sum of the numbers in array t.' },
  Fibonacci: { title: 'Fibonacci', statement: 'Write fib(n) that returns the n-th Fibonacci number (fib(0) = 0, fib(1) = 1).', hint: 'fib(n) = fib(n - 1) + fib(n - 2).' },
  'Boss Programmation : compteur': { title: 'Programming boss: counter', statement: 'Write a class Compteur with a method incrementer() that returns the new value (starting at 0), then a function test(n) that creates a Compteur, calls incrementer() n times and returns the last value.', hint: 'Store the value in this.valeur.' },
  'Élèves majeurs': { title: 'Adult students', statement: 'List the name of the students aged 18 or more.', hint: 'Use WHERE age >= 18.' },
  'Élèves et classes': { title: 'Students and classes', statement: "List each student's name and the name of their class (columns nom, classe)." },
  'Boss SQL : effectifs': { title: 'SQL boss: class sizes', statement: 'For each class, list its name and its number of students (columns nom, effectif), sorted by size descending.', hint: 'JOIN, then GROUP BY c.nom, ORDER BY effectif DESC.' },
  'Poignée de main': { title: 'Handshake', statement: 'What is the first segment sent by the client to open a TCP connection?' },
  'Codes HTTP': { title: 'HTTP status codes', statement: 'Which codes mean a client-side error?' },
  'Enregistrement IPv6': { title: 'IPv6 record', statement: 'Which DNS record type maps a name to an IPv6 address?' },
  'Boss Réseau : hôtes': { title: 'Networking boss: hosts', statement: 'Write nbHotes(prefixe) that returns the number of usable host addresses for an IPv4 prefix between 1 and 30.', hint: '2 to the power (32 - prefix), minus 2.' },
};

module.exports = { challengesEn };
