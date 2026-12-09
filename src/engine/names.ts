// Namenslisten für den fiktiven Beispieldatensatz. Kombinationen sind frei erfunden.
// Ähnlichkeiten mit realen Personen, Orten oder Vereinen sind zufällig.

export const FIRST: Record<string, string[]> = {
  GER: ['Lukas', 'Jonas', 'Leon', 'Finn', 'Tim', 'Felix', 'Niklas', 'Jan', 'Moritz', 'Paul', 'Max', 'Tom', 'Erik', 'David', 'Simon', 'Julian', 'Fabian', 'Florian', 'Sebastian', 'Kevin', 'Marco', 'Dennis', 'Patrick', 'Tobias', 'Philipp', 'Benedikt', 'Malte', 'Lars', 'Hannes', 'Till', 'Ole', 'Nils', 'Jannik', 'Marvin', 'Dominik', 'Christoph', 'Robin', 'Sven', 'Kai', 'Mats'],
  ENG: ['Jack', 'Harry', 'George', 'Oliver', 'Charlie', 'James', 'Thomas', 'Joe', 'Daniel', 'Ryan', 'Callum', 'Liam', 'Connor', 'Jordan', 'Kyle', 'Mason', 'Lewis', 'Reece', 'Ben', 'Sam', 'Aaron', 'Jamie', 'Luke', 'Adam', 'Nathan', 'Owen', 'Tyler', 'Ethan', 'Alfie', 'Freddie'],
  ESP: ['Pablo', 'Javier', 'Sergio', 'Alejandro', 'Daniel', 'Carlos', 'Álvaro', 'Diego', 'Adrián', 'Iván', 'Raúl', 'Marcos', 'Rubén', 'Hugo', 'Mario', 'Jorge', 'Víctor', 'Íker', 'Unai', 'Aitor', 'Gonzalo', 'Rodrigo', 'Nacho', 'Óscar', 'Borja', 'Dani', 'Fran', 'Luis', 'Manuel', 'Andrés'],
  ITA: ['Luca', 'Marco', 'Andrea', 'Matteo', 'Alessandro', 'Lorenzo', 'Davide', 'Simone', 'Federico', 'Riccardo', 'Gabriele', 'Stefano', 'Giorgio', 'Nicolò', 'Tommaso', 'Francesco', 'Daniele', 'Fabio', 'Paolo', 'Emanuele', 'Gianluca', 'Mattia', 'Leonardo', 'Pietro', 'Filippo', 'Giacomo', 'Antonio', 'Michele', 'Roberto', 'Salvatore'],
  FRA: ['Lucas', 'Hugo', 'Théo', 'Antoine', 'Maxime', 'Clément', 'Julien', 'Nicolas', 'Romain', 'Thomas', 'Alexandre', 'Kylian', 'Mathis', 'Enzo', 'Louis', 'Baptiste', 'Quentin', 'Florian', 'Adrien', 'Benjamin', 'Corentin', 'Yanis', 'Rayan', 'Matthieu', 'Pierre', 'Valentin', 'Bastien', 'Jérémy', 'Raphaël', 'Gaël'],
  NED: ['Daan', 'Sem', 'Bram', 'Thijs', 'Ruben', 'Jesse', 'Stijn', 'Joris', 'Wout', 'Teun'],
  POR: ['João', 'Tiago', 'Rui', 'Diogo', 'Gonçalo', 'Nuno', 'Bruno', 'Rafael', 'André', 'Pedro'],
  BRA: ['Gabriel', 'Lucas', 'Matheus', 'Thiago', 'Vinícius', 'Rafael', 'Felipe', 'Bruno', 'Caio', 'Renan'],
  POL: ['Jakub', 'Kacper', 'Mateusz', 'Piotr', 'Bartosz', 'Michał', 'Krzysztof', 'Kamil', 'Tomasz', 'Łukasz'],
  CRO: ['Luka', 'Ivan', 'Marko', 'Ante', 'Josip', 'Mateo', 'Domagoj', 'Petar', 'Nikola', 'Filip'],
  DEN: ['Mads', 'Rasmus', 'Mikkel', 'Oliver', 'Frederik', 'Anders', 'Kasper', 'Emil', 'Jonas', 'Magnus'],
  SWE: ['Erik', 'Oscar', 'Gustav', 'Viktor', 'Albin', 'Hampus', 'Linus', 'Filip', 'Isak', 'Axel'],
  AUT: ['Florian', 'Stefan', 'Lukas', 'David', 'Philipp', 'Christoph', 'Manuel', 'Patrick', 'Andreas', 'Michael'],
  SUI: ['Luca', 'Noah', 'Nico', 'Remo', 'Silvan', 'Yann', 'Fabian', 'Cédric', 'Joël', 'Dario'],
  TUR: ['Emre', 'Burak', 'Mert', 'Can', 'Kerem', 'Arda', 'Hakan', 'Okan', 'Cenk', 'Baris'],
  SRB: ['Nemanja', 'Stefan', 'Aleksandar', 'Dusan', 'Milos', 'Uros', 'Lazar', 'Vuk', 'Strahinja', 'Filip'],
  ARG: ['Matías', 'Nicolás', 'Facundo', 'Lautaro', 'Agustín', 'Joaquín', 'Franco', 'Ezequiel', 'Santiago', 'Tomás'],
  NGA: ['Chidi', 'Emeka', 'Tunde', 'Samuel', 'Victor', 'Ahmed', 'Kelechi', 'Wilfred', 'Moses', 'Ola'],
  SEN: ['Moussa', 'Cheikh', 'Ismaïla', 'Pape', 'Mamadou', 'Abdou', 'Idrissa', 'Babacar', 'Lamine', 'Ousmane'],
  JPN: ['Takumi', 'Daichi', 'Kaito', 'Ritsu', 'Hiroki', 'Yuto', 'Kenta', 'Shota', 'Ren', 'Sota'],
  USA: ['Tyler', 'Brandon', 'Christian', 'Josh', 'Weston', 'Zack', 'Cody', 'Logan', 'Chase', 'Bryce'],
};

export const LAST: Record<string, string[]> = {
  GER: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Becker', 'Hoffmann', 'Schäfer', 'Koch', 'Richter', 'Klein', 'Wolf', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hartmann', 'Lange', 'Werner', 'Krause', 'Lehmann', 'Köhler', 'Maier', 'Walter', 'König', 'Huber', 'Kaiser', 'Fuchs', 'Peters', 'Möller', 'Jung', 'Hahn', 'Vogel', 'Keller', 'Frank', 'Berger', 'Winkler', 'Roth', 'Beck', 'Lorenz', 'Baumann', 'Franke', 'Albrecht', 'Ludwig', 'Sommer', 'Brandt', 'Graf', 'Kuhn', 'Pohl', 'Engel', 'Horn', 'Busch', 'Bergmann', 'Thomas', 'Voigt', 'Sauer', 'Arnold', 'Wolff', 'Pfeiffer'],
  ENG: ['Smith', 'Jones', 'Taylor', 'Brown', 'Williams', 'Wilson', 'Johnson', 'Davies', 'Robinson', 'Wright', 'Thompson', 'Evans', 'Walker', 'White', 'Roberts', 'Green', 'Hall', 'Wood', 'Jackson', 'Clarke', 'Harris', 'Lewis', 'Cooper', 'King', 'Baker', 'Turner', 'Hill', 'Ward', 'Morris', 'Parker', 'Cook', 'Bennett', 'Shaw', 'Fletcher', 'Barnes', 'Hughes', 'Mills', 'Price', 'Holmes', 'Kelly'],
  ESP: ['García', 'Fernández', 'González', 'Rodríguez', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Martín', 'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina', 'Castro', 'Ortega', 'Delgado', 'Rubio', 'Marín', 'Sanz', 'Iglesias', 'Medina', 'Garrido', 'Cortés'],
  ITA: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone', 'Longo', 'Gentile', 'Martinelli', 'Vitale', 'Serra', 'Coppola', 'De Santis', 'Fabbri', 'Marchetti', 'Bellini'],
  FRA: ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau', 'Simon', 'Laurent', 'Lefebvre', 'Michel', 'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel', 'Girard', 'André', 'Mercier', 'Dupont', 'Lambert', 'Bonnet', 'François', 'Martinez', 'Legrand', 'Garnier', 'Faure', 'Rousseau', 'Blanc', 'Guerin', 'Muller', 'Henry', 'Roussel', 'Nicolas', 'Perrin'],
  NED: ['de Vries', 'Jansen', 'van Dijk', 'Bakker', 'Visser', 'Smit', 'Meijer', 'de Boer', 'Mulder', 'de Groot', 'Bos', 'Vos'],
  POR: ['Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Sousa', 'Fernandes', 'Gomes', 'Lopes'],
  BRA: ['Souza', 'Lima', 'Alves', 'Ribeiro', 'Carvalho', 'Araújo', 'Barbosa', 'Rocha', 'Dias', 'Nascimento', 'Moreira', 'Cardoso'],
  POL: ['Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kowalczyk', 'Kamiński', 'Lewandowicz', 'Zieliński', 'Szymański', 'Woźniak', 'Dąbrowski', 'Kozłowski'],
  CRO: ['Horvat', 'Kovačević', 'Babić', 'Marić', 'Jurić', 'Novak', 'Knežević', 'Vuković', 'Perić', 'Matić', 'Pavlović', 'Božić'],
  DEN: ['Nielsen', 'Jensen', 'Hansen', 'Pedersen', 'Andersen', 'Christensen', 'Larsen', 'Sørensen', 'Rasmussen', 'Jørgensen', 'Madsen', 'Kristensen'],
  SWE: ['Johansson', 'Andersson', 'Karlsson', 'Nilsson', 'Eriksson', 'Larsson', 'Olsson', 'Persson', 'Svensson', 'Gustafsson', 'Lindqvist', 'Berg'],
  AUT: ['Gruber', 'Huber', 'Bauer', 'Wagner', 'Pichler', 'Steiner', 'Moser', 'Mayer', 'Hofer', 'Leitner', 'Berger', 'Fuchs'],
  SUI: ['Meier', 'Brunner', 'Baumann', 'Frei', 'Zbinden', 'Gerber', 'Widmer', 'Keller', 'Huber', 'Schmid', 'Steiner', 'Kälin'],
  TUR: ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Aslan'],
  SRB: ['Jovanović', 'Petrović', 'Nikolić', 'Marković', 'Đorđević', 'Stojanović', 'Ilić', 'Stanković', 'Pavlović', 'Milošević', 'Popović', 'Kostić'],
  ARG: ['Fernández', 'Rodríguez', 'Gómez', 'Díaz', 'Acosta', 'Benítez', 'Medina', 'Herrera', 'Suárez', 'Aguirre', 'Pereyra', 'Ledesma'],
  NGA: ['Okafor', 'Adeyemi', 'Eze', 'Nwosu', 'Balogun', 'Okonkwo', 'Ibrahim', 'Musa', 'Obi', 'Ogunleye', 'Chukwu', 'Bello'],
  SEN: ['Diop', 'Ndiaye', 'Sarr', 'Mbaye', 'Fall', 'Diallo', 'Gueye', 'Faye', 'Sow', 'Cissé', 'Niang', 'Ba'],
  JPN: ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Yoshida', 'Yamada'],
  USA: ['Miller', 'Davis', 'Anderson', 'Moore', 'Martin', 'Clark', 'Young', 'Allen', 'Scott', 'Adams', 'Nelson', 'Carter'],
};

export const FOREIGN_POOL = ['NED', 'POR', 'BRA', 'POL', 'CRO', 'DEN', 'SWE', 'AUT', 'SUI', 'TUR', 'SRB', 'ARG', 'NGA', 'SEN', 'JPN', 'USA'];

export const NAT_NAMES: Record<string, string> = {
  GER: 'Deutschland', ENG: 'England', ESP: 'Spanien', ITA: 'Italien', FRA: 'Frankreich', NED: 'Niederlande', POR: 'Portugal', BRA: 'Brasilien',
  POL: 'Polen', CRO: 'Kroatien', DEN: 'Dänemark', SWE: 'Schweden', AUT: 'Österreich', SUI: 'Schweiz', TUR: 'Türkei', SRB: 'Serbien',
  ARG: 'Argentinien', NGA: 'Nigeria', SEN: 'Senegal', JPN: 'Japan', USA: 'USA',
};

// Fiktive Ortsnamen
export const CITIES: Record<string, string[]> = {
  GER: ['Lindenau', 'Rheinbrück', 'Hohenstein', 'Waldmark', 'Ostergau', 'Kaltenbach', 'Mühlhausen am See', 'Steinfurth', 'Neuweiler', 'Eichenried', 'Grünwald', 'Hafenstadt', 'Bergheide', 'Sonnefeld', 'Lauterbrunn', 'Falkenau', 'Rosenheide', 'Altenmoor', 'Brückendorf', 'Silberstadt', 'Kronach am Rhein', 'Westerkamp', 'Ellerbrook', 'Moorhausen', 'Lichtenau', 'Wiesental', 'Sandhagen', 'Tannenberg', 'Hochfeld', 'Seeburg', 'Ahrensfelde', 'Birkenwerder', 'Elbhafen', 'Nordhagen', 'Schwanstein', 'Glockendorf', 'Hammerau', 'Kesselbrunn', 'Marienthal', 'Ulmenrode', 'Vogelsang', 'Weidenhof', 'Zollbrück', 'Buchenfeld', 'Kohlstedt', 'Lerchenau', 'Fichtelberg', 'Rabenstein', 'Möwenkoog', 'Eisenach am Bach', 'Feldkirchen', 'Hirschgrund', 'Ottersbach', 'Pappelau', 'Quellental', 'Stromberg', 'Talheim', 'Wolfsgrund'],
  ENG: ['Ashbury', 'Kingsford', 'Marlow Heath', 'Bramwick', 'Eastcombe', 'Hollowbridge', 'Redmoor', 'Stonebury', 'Westhaven', 'Thornfield', 'Oakhampton', 'Fenwick', 'Larkhill', 'Saltmarsh', 'Brightwater', 'Coldbrook', 'Dunmere', 'Harrowgate Vale', 'Millbrook', 'Northcliffe', 'Pendlebury', 'Riverside', 'Southwold Park', 'Tidewell'],
  ESP: ['Valdemora', 'Castelar', 'Sierra Alta', 'Puerto Lindo', 'Villaroja', 'San Esteban', 'Montealegre', 'Torrevieja Alta', 'Aguadulce', 'Peñaverde', 'Riosol', 'Campoblanco', 'Fuentenueva', 'Lomaclara', 'Santa Lucía del Mar', 'Valdeoro', 'Pinares', 'Costa Brava Sur', 'Alcarria', 'Viñaverde', 'Altamar', 'Robledal', 'Sotoreal', 'Cerro Azul'],
  ITA: ['Borgoleone', 'Valtorre', 'San Fedele', 'Montebello Alto', 'Lucerna', 'Portovento', 'Castelrosso', 'Pietrasanta Nuova', 'Rocca Bianca', 'Fontanella', 'Torre del Lago', 'Collevecchio', 'Monteverde', 'Acquaviva', 'Villanova', 'Belcastro', 'Campodoro', 'Serravalle', 'Laguna Blu', 'Pianoro', 'Vallefiore', 'Marina Grande', 'Selvapiana', 'Castelfranco Alto'],
  FRA: ['Montclair', 'Saint-Aubert', 'Valbonne-sur-Mer', 'Belleroche', 'Clairmont', 'Port-Lavande', 'Rochefleur', 'Beauchamp', 'Villeneuve-les-Prés', 'Montvert', 'Saint-Ambroise', 'Haute-Rive', 'Bellefontaine', 'Mareuil', 'Pierrelune', 'Châteaublanc', 'Lacroix-Sud', 'Bois-Doré', 'Sainte-Céline', 'Malbrun', 'Rivelune', 'Fontclaire'],
};

export const CLUB_PATTERNS: Record<string, string[]> = {
  GER: ['FC {c}', 'SV {c}', 'VfB {c}', 'TSV {c}', 'Borussia {c}', 'Eintracht {c}', 'Fortuna {c}', 'Union {c}', 'SpVgg {c}', 'Viktoria {c}', 'Rot-Weiß {c}', 'Blau-Weiß {c}', 'SC {c}', 'VfL {c}', '1. FC {c}', 'Germania {c}', 'Alemannia {c}', 'Sportfreunde {c}', 'FSV {c}', 'Arminia {c}'],
  ENG: ['{c} United', '{c} City', '{c} Rovers', '{c} Athletic', '{c} Town', '{c} Wanderers', '{c} Albion', '{c} County', '{c} FC', '{c} Rangers'],
  ESP: ['Real {c}', 'Atlético {c}', 'Deportivo {c}', 'CD {c}', 'UD {c}', '{c} CF', 'Racing {c}', 'Sporting {c}', 'SD {c}', 'CF {c}'],
  ITA: ['AC {c}', '{c} Calcio', 'US {c}', 'Sporting {c}', 'AS {c}', 'FC {c}', 'Virtus {c}', 'Pro {c}', 'Atletico {c}', 'Unione {c}'],
  FRA: ['Olympique {c}', 'AS {c}', 'FC {c}', 'Stade {c}', 'RC {c}', 'US {c}', 'SC {c}', 'AC {c}', 'En Avant {c}', 'Stade Club {c}'],
};

export const COLORS: [string, string][] = [
  ['#c8102e', '#ffffff'], ['#003da5', '#ffffff'], ['#006b3f', '#ffffff'], ['#ffd100', '#000000'], ['#000000', '#ffffff'],
  ['#5b2c83', '#ffffff'], ['#e35205', '#ffffff'], ['#00843d', '#ffd100'], ['#7a263a', '#87ceeb'], ['#1c2c5b', '#c8102e'],
  ['#ffffff', '#c8102e'], ['#ffffff', '#003da5'], ['#87ceeb', '#ffffff'], ['#8b0000', '#ffd100'], ['#004d98', '#a50044'],
  ['#2e7d32', '#000000'], ['#c62828', '#000000'], ['#0d47a1', '#ffd100'], ['#ff6f00', '#000000'], ['#4a148c', '#ffd100'],
];

export const STAFF_FIRST = ['Klaus', 'Peter', 'Jürgen', 'Uwe', 'Ralf', 'Frank', 'Thomas', 'Michael', 'Andreas', 'Stefan', 'Bernd', 'Holger', 'Rainer', 'Dieter', 'Wolfgang', 'Markus', 'Sabine', 'Petra', 'Claudia', 'Martina', 'Anja', 'Heike'];
export const GLOBAL_SPONSORS = ['Globex Industries', 'Stellar Motors Group', 'Quantara Telecom', 'Atlas Financial Holdings', 'Helion Electronics', 'Titan Global Logistics', 'Mondial Beverages', 'Novacore Software', 'Aerion Airways', 'Zentara Energy', 'Orbis Sportswear', 'Pacifica Cruises'];
export const NAMING_SPONSORS = ['Valoris Versicherungen', 'Nordstern Energie', 'Helion Elektronik', 'Quantara Telekom', 'Aurelia Bank', 'Vektor Automobile', 'Solvia Solar', 'Brightline Logistik', 'Kronos Uhren', 'Merkura Handel', 'Lumen Technologies', 'Arcadia Reisen', 'Zephyr Airlines', 'Castell Brauerei', 'Orbitas Mobilfunk', 'Fortis Baustoffe', 'Novaris Pharma', 'Polarlicht Versand'];
export const ARENA_STYLES = ['{b} Arena', '{b} Park', '{b}-Stadion', '{b} Field', '{b} Dome', '{b} Arena', '{b} Stadium'];
export const BOARD_SPONSORS = ['Polaris Mobilfunk', 'Vela Motors', 'Aurora Bank', 'Kestrel Sportswear', 'Halcyon Airlines', 'Brightwell Energie', 'Orion Logistik', 'Zenit Versicherungen', 'Falkner Bräu', 'Meridian Reisen', 'Autohaus Lindner', 'Brauerei Feldmann', 'Bäckerei Kranz', 'Elektro Brandt', 'Möbel Jansen', 'Getränke Hoff', 'Baustoffe Reuter', 'Druckerei Weißhaupt', 'Sanitär Krämer', 'Optik Mertens', 'Malerbetrieb Kühn', 'Fitness Vital', 'Pizzeria Bella Vista', 'Gartenbau Grünzeug', 'Spedition Albers', 'Elektronik Funkenflug', 'Kanzlei Berger & Roth', 'Dachdecker Firstlinie', 'Autoglas Klarblick', 'Hotel Am Stadtpark', 'Zahnarzt Dr. Weiland', 'Steuerbüro Zahlenwerk', 'Tankstelle Freie Fahrt', 'Wurstwaren Metzgerei Huber', 'Immobilien Stadtkern', 'Schreinerei Holzwurm', 'Pflegedienst Lichtblick', 'IT-Systeme Bytebrücke', 'Kfz-Werkstatt Ölwechsel', 'Eiscafé Venezia'];
export const BOARD_COLORS: [string, string][] = [['#d62828', '#ffffff'], ['#1d4ed8', '#ffffff'], ['#111827', '#facc15'], ['#16a34a', '#ffffff'], ['#f97316', '#ffffff'], ['#ffffff', '#1f2937'], ['#7c3aed', '#ffffff'], ['#0ea5e9', '#0b1d33'], ['#facc15', '#111827'], ['#be123c', '#fde68a'], ['#0f766e', '#ffffff'], ['#334155', '#38bdf8']];
export const SPONSORS = ['Brauhaus Krone', 'Nordlicht Energie', 'Autohaus Sternberg', 'Versicherung Fels', 'Teleport Mobilfunk', 'Bäckerei Goldkorn', 'Logistik Ostwind', 'Baumarkt Hammer & Co', 'Sparkasse Talgrund', 'Getränke Quellfrisch', 'Elektro Blitz', 'Reisebüro Fernweh', 'Spedition Adler', 'Möbelhaus Eiche', 'Software Pixelwerk', 'Apotheke Linde', 'Fitness Kraftwerk', 'Druckerei Letter', 'Solar Sonnenfeld', 'Kaffee Röstwerk'];
