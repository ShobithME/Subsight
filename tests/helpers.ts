import { parseTTML } from "../src/features/parser/ttml-parser";
import type { SubtitleDocument } from "../src/types/subtitle";

export const MINIMAL_TTML = `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xmlns:tts="http://www.w3.org/ns/ttml#styling" xml:lang="en" ttp:frameRate="24" ttp:timeBase="media" ttp:displayAspectRatio="16 9" tts:extent="1920px 1080px">
  <head>
    <metadata><title>Fixture</title></metadata>
    <styling>
      <style xml:id="basic" tts:color="#DCDCDC" tts:fontFamily="proportionalSansSerif" tts:fontSize="100%"/>
    </styling>
    <layout>
      <region xml:id="bottom" tts:origin="10% 80%" tts:extent="80% 12%"/>
    </layout>
  </head>
  <body>
    <div>
      <p xml:id="p1" begin="00:00:01.000" end="00:00:03.000" region="bottom" style="basic">Hello world.</p>
      <p xml:id="p2" begin="00:00:03.200" end="00:00:05.200" region="bottom" style="basic">Second cue.</p>
    </div>
  </body>
</tt>`;

export const BBC_GOOD_TTML = `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xmlns:tts="http://www.w3.org/ns/ttml#styling" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xmlns:ebutts="urn:ebu:tt:style" xmlns:itts="http://www.w3.org/ns/ttml/profile/imsc1#styling" xmlns:ittp="http://www.w3.org/ns/ttml/profile/imsc1#parameter" xml:lang="en" ttp:timeBase="media" ttp:cellResolution="32 15" ittp:activeArea="0% 0% 100% 100%">
  <head>
    <metadata><ttm:copyright>Demo</ttm:copyright></metadata>
    <styling>
      <style xml:id="pStyle" tts:fontFamily="ReithSans, Arial, Roboto, proportionalSansSerif, default" tts:fontSize="100%" tts:lineHeight="120%" ebutts:linePadding="0.5c" itts:fillLineGap="true"/>
      <style xml:id="sStyle" tts:color="#ffffffff" tts:backgroundColor="#000000ff"/>
    </styling>
    <layout>
      <region xml:id="r1" tts:origin="10% 80%" tts:extent="80% 15%" tts:displayAlign="after" tts:overflow="visible" tts:backgroundColor="#00000000"/>
    </layout>
  </head>
  <body>
    <div>
      <p xml:id="p1" begin="00:00:01.000" end="00:00:03.000" region="r1" style="pStyle"><span style="sStyle">Hello world.</span></p>
      <p xml:id="p2" begin="00:00:05.000" end="00:00:07.000" region="r1" style="pStyle"><span style="sStyle">Second cue.</span></p>
    </div>
  </body>
</tt>`;

export function parseFixture(xml: string, fileName = "fixture.ttml"): SubtitleDocument {
  return parseTTML(xml, fileName, new TextEncoder().encode(xml));
}

export function buildLargeTtml(cueCount: number): string {
  const cues = Array.from({ length: cueCount }, (_, index) => {
    const begin = (index * 2 + 1).toFixed(3);
    const end = (index * 2 + 2.5).toFixed(3);
    return `      <p xml:id="p${index + 1}" begin="${begin}s" end="${end}s" region="bottom">Cue ${index + 1} text.</p>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xmlns:tts="http://www.w3.org/ns/ttml#styling" xml:lang="en" ttp:frameRate="25" ttp:timeBase="media" tts:extent="1920px 1080px">
  <head>
    <styling><style xml:id="basic" tts:color="white"/></styling>
    <layout><region xml:id="bottom" tts:origin="10% 80%" tts:extent="80% 12%"/></layout>
  </head>
  <body>
    <div>
${cues}
    </div>
  </body>
</tt>`;
}
