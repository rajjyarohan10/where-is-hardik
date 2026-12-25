/**
 * One Qatar Airways photo per aircraft type, from Wikimedia Commons (files in public/aircraft/).
 * The licences require crediting the photographer, so keep the credit wherever a photo is shown.
 */
export interface AircraftPhoto {
  match: RegExp;
  file: string;
  label: string;
  by: string;
  license: string;
  source: string;
}

const QATAR: AircraftPhoto[] = [
  { match: /777-?F/i, file: 'b77f.jpg', label: 'Boeing 777F', by: 'N509FZ', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:A7-BFA@HKG_(20181205100541).jpg' },
  { match: /777-2/i, file: 'b77l.jpg', label: 'Boeing 777-200LR', by: 'Galandil', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:A7-BBB_LEMD_6-12-2011_(1).jpg' },
  { match: /777-3/i, file: 'b77w.jpg', label: 'Boeing 777-300ER', by: 'Aero Icarus from Zürich, Switzerland', license: 'CC BY-SA 2.0', source: 'https://commons.wikimedia.org/wiki/File:Qatar_Airways_Boeing_777-300ER;_A7-BAF@FRA;16.07.2011_609gu_(6190539992).jpg' },
  { match: /787-8/i, file: 'b788.jpg', label: 'Boeing 787-8', by: 'Aero Icarus from Zürich, Switzerland', license: 'CC BY-SA 2.0', source: 'https://commons.wikimedia.org/wiki/File:Qatar_Airways_Boeing_787-800_Dreamliner;_A7-BCK@ZRH;14.01.2013_687bp_(8379792757).jpg' },
  { match: /787-9/i, file: 'b789.jpg', label: 'Boeing 787-9', by: 'Oscaracton', license: 'CC BY 4.0', source: 'https://commons.wikimedia.org/wiki/File:A7-BHL_Qatar_B789_EGPH.jpg' },
  { match: /A350-10/i, file: 'a35k.jpg', label: 'Airbus A350-1000', by: 'Juke Schweizer', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Qatar_Airways_Airbus_A350-1000.jpg' },
  { match: /A350-9/i, file: 'a359.jpg', label: 'Airbus A350-900', by: 'TJDarmstadt', license: 'CC BY 2.0', source: 'https://commons.wikimedia.org/wiki/File:Qatar_Airways_A350-900_(A7-ALI)_@_FRA,_Aug_2017.jpg' },
  { match: /A380/i, file: 'a388.jpg', label: 'Airbus A380', by: 'Joshua Doubek', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Airbus_A380_Qatar_Airways.jpg' },
  { match: /A330-2/i, file: 'a332.jpg', label: 'Airbus A330-200', by: 'Aero Icarus from Zürich, Switzerland', license: 'CC BY-SA 2.0', source: 'https://commons.wikimedia.org/wiki/File:Qatar_Airways_Airbus_A330-200;_A7-ACA@FRA;09.07.2010_581ir_(4783422776).jpg' },
  { match: /A330-3/i, file: 'a333.jpg', label: 'Airbus A330-300', by: 'Ken Fielding', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:A7-AEB_A330-302_Qatar_FRA_03OCT08_(3170429783).jpg' },
  { match: /A320/i, file: 'a320.jpg', label: 'Airbus A320', by: 'sandexx', license: 'CC BY 3.0', source: 'https://commons.wikimedia.org/wiki/File:Airbus_A320_(Qatar_Airways)_Paleopolis_163,_Kerkira.jpg' },
];

/** Photo for a flight, or undefined when it isn't a Qatar flight or we have no photo of that type. */
export function photoFor(callsign: string, aircraftType: string): AircraftPhoto | undefined {
  if (!/^QTR/i.test(callsign)) return undefined;
  return QATAR.find((p) => p.match.test(aircraftType));
}
