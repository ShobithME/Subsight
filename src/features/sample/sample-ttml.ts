/**
 * A small, entirely original TTML document bundled with the app so
 * "See Sample Scan" can populate the global store without a real
 * upload. Nothing here is drawn from any existing film or show —
 * it's a generic diner scene written for demo purposes only.
 */
export const SAMPLE_TTML = `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xmlns:tts="http://www.w3.org/ns/ttml#styling" xml:lang="en" ttp:frameRate="25" ttp:timeBase="media" tts:extent="1920px 1080px">
  <head>
    <metadata>
      <title>Sample Scan — Diner, Night</title>
      <copyright>Original demo content, SubSight</copyright>
    </metadata>
    <styling>
      <style xml:id="basic" tts:color="white" tts:fontFamily="sansSerif" tts:fontSize="100%" />
      <style xml:id="emphasis" tts:color="white" tts:fontStyle="italic" />
    </styling>
    <layout>
      <region xml:id="bottom" style="basic" tts:origin="10% 78%" tts:extent="80% 15%" />
      <region xml:id="top" style="basic" tts:origin="10% 8%" tts:extent="80% 15%" />
    </layout>
  </head>
  <body>
    <div>
      <p xml:id="p1" begin="00:00:01.000" end="00:00:03.400" region="bottom">Rain again. Same booth as always.</p>
      <p xml:id="p2" begin="00:00:03.600" end="00:00:06.100" region="bottom">You want the usual, or something new tonight?</p>
      <p xml:id="p3" begin="00:00:06.400" end="00:00:08.900" region="bottom">Coffee. Black. Don't ask twice.</p>
      <p xml:id="p4" begin="00:00:09.200" end="00:00:12.000" region="bottom">[ door bell chimes ]</p>
      <p xml:id="p5" begin="00:00:12.300" end="00:00:15.200" region="top" style="emphasis">She's here. Don't look up.</p>
      <p xml:id="p6" begin="00:00:15.500" end="00:00:18.000" region="bottom">I wasn't going to.</p>
      <p xml:id="p7" begin="00:00:18.400" end="00:00:21.700" region="bottom">You always say that, and you always do.</p>
      <p xml:id="p8" begin="00:00:22.000" end="00:00:24.500" region="bottom">Fine. Maybe once.</p>
      <p xml:id="p9" begin="00:00:25.000" end="00:00:28.800" region="bottom">Two coffees, then. On me, for once.</p>
      <p xml:id="p10" begin="00:00:29.100" end="00:00:31.600" region="bottom">Careful. That almost sounded generous.</p>
      <p xml:id="p11" begin="00:00:32.000" end="00:00:35.400" region="bottom">Don't get used to it.</p>
      <p xml:id="p12" begin="00:00:35.700" end="00:00:38.900" region="top" style="emphasis">She's leaving. Guess we'll never know.</p>
      <p xml:id="p13" begin="00:00:39.200" end="00:00:42.000" region="bottom">Some other night, maybe.</p>
      <p xml:id="p14" begin="00:00:42.400" end="00:00:45.000" region="bottom">There's always some other night.</p>
    </div>
  </body>
</tt>`;
