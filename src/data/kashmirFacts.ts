/**
 * Short "did you know" facts shown while the app is loading (WAN-23), so a wait
 * becomes a small moment with Kashmir instead of a blank spinner.
 *
 * Keep them short (they sit under a spinner on a phone), true, and about the
 * place and its culture: towns, crafts, food, festivals, language and poets.
 * Nothing political. If you aren't sure a fact is right, leave it out.
 */
export const KASHMIR_FACTS: string[] = [
  'Kashmiri saffron is grown on the karewa plateaus around Pampore, often called the saffron town of Kashmir.',
  'Saffron is the dried stigma of a crocus flower. Each flower gives just three red threads.',
  'Dal Lake in Srinagar is famous for its houseboats and shikaras, the small wooden boats that carry people across it.',
  'Srinagar sits on the banks of the Jhelum river, known in Kashmiri as the Vyeth.',
  'Lal Ded, also called Lalleshwari, was a 14th-century mystic whose short verses, vakhs, are still quoted today.',
  'Habba Khatun, the “Nightingale of Kashmir”, was a 16th-century poet whose love songs are still sung.',
  'Mahjoor (Ghulam Ahmad Mahjoor) is often called the poet of Kashmir, and wrote in Kashmiri in the 20th century.',
  'Wazwan is the Kashmiri feast of many courses, cooked by master chefs called wazas.',
  'Rogan josh and goshtaba are two of the best-loved dishes of the wazwan feast.',
  'Kahwa is green tea brewed with saffron, cardamom, cinnamon and almonds.',
  'Noon chai, the pink salt tea, gets its colour from a pinch of baking soda.',
  'Tea in Kashmir is traditionally made in a samovar, a metal urn with a coal chamber running through the middle.',
  'A kangri is a clay pot of hot embers inside a wicker basket, carried under the pheran to keep warm in winter.',
  'The pheran is the long, loose woollen gown worn in Kashmir through the cold months.',
  'Pashmina wool comes from the fine undercoat of Changthangi goats from the high plateaus of Ladakh.',
  'Papier-mâché from Kashmir is painted by hand with flowers and birds, layer upon layer.',
  'The chinar is a great plane tree whose leaves turn fiery red and gold in autumn. You see its leaf in this app.',
  'Chillai Kalan is the 40 coldest days of the Kashmiri winter, from late December to the end of January.',
  'Gulmarg, the “meadow of flowers”, is one of the best-known ski resorts in South Asia.',
  'Pahalgam, in the Lidder valley, is a starting point for the yearly Amarnath pilgrimage.',
  'The Mughal gardens of Srinagar, like Shalimar Bagh and Nishat Bagh, were laid out in terraces down to Dal Lake.',
  'Kashmiri is written in a Perso-Arabic script, with extra marks for vowels that Urdu does not have.',
  'Kashmiri speakers call their own language Koshur.',
  'Wular Lake, north of Srinagar, is one of the largest freshwater lakes in South Asia.',
  'Walnuts and almonds from Kashmir are known across India, and walnut wood is carved into fine furniture.',
  'Kashmiri willow is used to make cricket bats, many of them in the Anantnag area.',
  'Tulips bloom by the million each spring in Srinagar’s tulip garden on the slopes of the Zabarwan hills.',
];

/** A random starting point, so the same fact isn't the first one every time. */
export function randomFactIndex(): number {
  return Math.floor(Math.random() * KASHMIR_FACTS.length);
}
