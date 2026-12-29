/** A national contest is called after its country or its people: the Polish MO is "Poland 2003 2", too. */
export const COUNTRIES = new Map(
	`albanian albania, argentine argentina, argentinian argentina, armenian armenia, australian australia, austrian austria,
	azerbaijani azerbaijan, belarusian belarus, belgian belgium, bosnian bosnia, brazilian brazil, british britain,
	bulgarian bulgaria, canadian canada, chilean chile, chinese china, colombian colombia, croatian croatia, cuban cuba,
	danish denmark, dutch netherlands, estonian estonia, finnish finland, french france, georgian georgia, german germany,
	greek greece, hungarian hungary, icelandic iceland, indian india, indonesian indonesia, iranian iran, irish ireland,
	israeli israel, italian italy, japanese japan, kazakh kazakhstan, korean korea, latvian latvia, lithuanian lithuania,
	macedonian macedonia, malaysian malaysia, mexican mexico, moldovan moldova, mongolian mongolia, norwegian norway,
	peruvian peru, philippine philippines, polish poland, portuguese portugal, romanian romania, russian russia,
	serbian serbia, slovak slovakia, slovenian slovenia, spanish spain, swedish sweden, swiss switzerland,
	taiwanese taiwan, thai thailand, turkish turkey, ukrainian ukraine, vietnamese vietnam`
		.split(',')
		.map((pair): [string, string] => {
			const [people, country] = pair.trim().split(' ');
			return [people, country];
		})
);
