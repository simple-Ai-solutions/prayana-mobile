// One cover photo per package, and no two packages share one: the list showed
// the same photo on up to 11 cards (e.g. every Andaman trip), which read as one
// trip repeated. Picked on 2026-12-10 from each package's own photos (gallery,
// then its day-by-day plan), comparing the pictures themselves so a photo stored
// under two names still counts once; the colour-picked covers were kept where
// unique, and hotel rooms, ads, interiors and dull shots were left out.
// Andaman trips also draw on our destination library for places on their route
// (Cellular Jail, Ross Island, Baratang caves, Natural Bridge, mangroves), so
// their cards aren't all sea: landmarks first, then reef, then the best beaches.
// Real photos only, nothing generated. Packages added later fall back to their
// primary photo, and the list still never repeats one (see uniqueCovers).
export const PACKAGE_COVERS: Record<string, string> = {
  '6a8d554db9b54815cd9ead53': 'https://prayanaai.com/images/place-specific/ChIJkYHLIPxP0i0RlQTbpxuNuQw/img-1_google_places_a8665e0c.jpg', // A Great Bali Experience — 6N/7D (4N Kuta | 2N Ubud)
  '6a8d554db9b54815cd9ead54': 'https://prayanaai.com/images/place-specific/ChIJ4wD5Iwsi0i0R7QRsOGmJGo0/img-1_google_places_65717b1d.jpg', // A Great Bali Experience — 7N/8D (4N Kuta | 3N Ubud)
  '6a8d1ff1041b17122a01fcba': 'https://prayanaai.com/images/place-specific/ChIJ-Rhi8D69RzkR77pNISKJyqU/img-1_google_places_d975e91c.jpg', // A Taste Of Royalty — 11N/12D
  '6a87a2c7c926dfe76ecec7d4': 'https://prayanaai.com/images/place-specific/ChIJT1JzJA6U4TkRhSx8muabEzk/img-1_google_places_2335da9f.jpg', // A Week in Western Bhutan — 7N/8D
  '6a90218dc4e8da5713be4137': 'https://prayanaai.com/images/place-specific/ChIJb2p6mnFxczkREdvYvrZcuHk/img-1_google_places_279ee88f.jpg', // A Weekend in Braj — 2N/3D
  '6a8d554db9b54815cd9ead51': 'https://prayanaai.com/images/place-specific/ChIJQw23KrxG0i0RjrRKL-Gq_oI/img-1_google_places_e4a91696.jpg', // A short trip to Bali — 4N/5D (2N Kuta | 2N Ubud)
  '6a8d554db9b54815cd9ead52': 'https://prayanaai.com/images/place-specific/ChIJq95xT4I30i0RaU3j93Diq8o/img-1_google_places_a471f7d1.jpg', // A short trip to Bali — 5N/6D (3N Kuta | 2N Ubud)
  '6a8c3e5a49f0bbaa649f63e7': 'https://prayanaai.com/images/destination-galleries/andaman-and-nicobar-islands/japanese-bunkers/gallery-7_google_places_dc303d46.jpg', // Andaman 3N/4D — Port Blair (3N PB ONLY)
  '6a8c4877237e5035c701947d': 'https://prayanaai.com/images/place-specific/ChIJieNQs0aViDARBI4jdJozQ2E/img-3_google_places_4bb8c39f.jpg', // Andaman 4N/5D — Port Blair, Havelock
  '6a8c3e5a49f0bbaa649f643c': 'https://prayanaai.com/images/place-specific/ChIJk6pG0prTiDARvRqcSV6kYqU/img-1_google_places_02fc7066.jpg', // Andaman 4N/5D — Port Blair, Havelock (2N PB + 2N HL)
  '6a8c3e5a49f0bbaa649f6464': 'https://prayanaai.com/images/destination-galleries/krishna-nagar-village/lalaji-bay/gallery-1_google_places_2678bc4f.jpg', // Andaman 4N/5D — Port Blair, Havelock (3N PB + 1N HL)
  '6a8c3e5a49f0bbaa649f6412': 'https://prayanaai.com/images/place-specific/ChIJnQTbz_yUiDARZe3cbXfj1WA/img-1_google_places_99f2028e.jpg', // Andaman 4N/5D — Port Blair, Havelock, Neil Island (2N PB + 1
  '6a8c4878237e5035c70194a0': 'https://prayanaai.com/images/place-specific/ChIJYYqPoSDaiDARU4ScV-oV1aA/img-1_google_places_ebb1fc4d.jpg', // Andaman 5N/6D — Port Blair, Havelock, Neil Island
  '6a8c3e5a49f0bbaa649f648a': 'https://prayanaai.com/images/place-specific/ChIJm0tSFUDTiDARkh1od6jz2ws/img-1_google_places_51d92d04.jpg', // Andaman 5N/6D — Port Blair, Havelock, Neil Island (2N PB + 2
  '6a8c3e5a49f0bbaa649f64b2': 'https://prayanaai.com/images/destination-galleries/andaman-islands/netaji-subhash-chandra-bose-statue/gallery-3_google_places_74179d83.jpg', // Andaman 5N/6D — Port Blair, Havelock, Neil Island (3N PB + 1
  '6a8c4878237e5035c70194c8': 'https://prayanaai.com/images/place-specific/ChIJxaP-SADbiDAR0KWo4oD3ld0/img-1_google_places_2aaba5f9.jpg', // Andaman 6N/7D — Port Blair, Havelock, Neil Island
  '6a8c3e5a49f0bbaa649f64d7': 'https://prayanaai.com/images/destination-galleries/havelock-island/swaraj-dweep-scuba/gallery-1_google_places_93fbdb3e.jpg', // Andaman 6N/7D — Port Blair, Havelock, Neil Island (3N PB + 2
  '6a8c3e5b49f0bbaa649f64fd': 'https://prayanaai.com/images/place-specific/ChIJxaP-SADbiDAR0KWo4oD3ld0/img-2_google_places_3f226d41.jpg', // Andaman 7N/8D — Port Blair, Havelock, Neil Island (4N PB + 2
  '6a8d5b9ab9b54815cd9ead57': 'https://prayanaai.com/images/place-specific/ChIJOeAPXtjTiDARv_Q-UaqqyCU/img-1_google_places_44c236e0.jpg', // Andaman Fixed Departure — 2N Port Blair, 2N Havelock, 1N Nei
  '6a8c423acf51f02f579a8867': 'https://prayanaai.com/images/place-specific/ChIJMx8PR33SiDAR-gWRWyf8lr4/img-1_google_places_ab2e48f5.jpg', // Andaman Honeymoon — Three Islands, Six Days
  '6a8c423bcf51f02f579a89af': 'https://prayanaai.com/images/place-specific/ChIJx9mLrPtKjzARietgfPly46E/img-1_google_places_5cf4fb4d.jpg', // Andaman Unhurried — Baratang Caves & Three Islands
  '6a8c4239cf51f02f579a87f6': 'https://prayanaai.com/images/destination-galleries/andaman-islands/netaji-subhash-chandra-bose-statue/gallery-9_google_places_d144c795.jpg', // Andaman for Two — Radhanagar Sunsets & Havelock
  '6a8c423bcf51f02f579a8944': 'https://prayanaai.com/images/place-specific/ChIJieNQs0aViDARBI4jdJozQ2E/img-1_google_places_f5ce1fe9.jpg', // Andaman in a Long Weekend — Port Blair & Havelock Day Trip
  '6a8c423acf51f02f579a88da': 'https://prayanaai.com/images/place-specific/ChIJ3xwbLC6ViDAR1j3Abv36OjI/img-1_google_places_529e96f8.jpg', // Andaman with Kids — Coral Island & Glass-Bottom Boats
  '6ab0f048569cbe4c2eb30c57': 'https://prayanaai.com/images/destination-galleries/krishna-nagar-village/kayaking-through-mangroves/gallery-2_google_places_613a3978.jpg', // Andaman — Havelock & Neil with two beach nights, 5N/6D
  '6ab0f047569cbe4c2eb30b86': 'https://prayanaai.com/images/place-names/andaman-islands/cellular-jail-national-memorial/img-2_google_places_72ac68dc.jpg', // Andaman — Port Blair & Havelock (2 nights each), 4N/5D
  '6ab0f043569cbe4c2eb30a9e': 'https://prayanaai.com/images/destination-galleries/andaman-islands/elephant-beach/gallery-7_google_places_90cad1dd.jpg', // Andaman — Port Blair & Havelock, 4N/5D
  '6ab0f048569cbe4c2eb30cc3': 'https://prayanaai.com/images/place-names/andaman-islands/cellular-jail-national-memorial/img-1_google_places_cd310ce4.jpg', // Andaman — Port Blair base with Havelock, 5N/6D
  '6ab0f04a569cbe4c2eb30eec': 'https://prayanaai.com/images/place-specific/ChIJ-fkAz5rTiDARUNcLO9f3-pA/img-1_google_places_523d1ae9.jpg', // Andaman — Port Blair, Havelock & Neil at leisure, 7N/8D
  '6ab0f049569cbe4c2eb30e0c': 'https://prayanaai.com/images/destination-galleries/krishna-nagar-village/kayaking-through-mangroves/gallery-3_google_places_ed17ba53.jpg', // Andaman — Port Blair, Havelock & Neil with Baratang, 6N/7D
  '6ab0f046569cbe4c2eb30b1c': 'https://prayanaai.com/images/destination-galleries/krishna-nagar-village/lalaji-bay/gallery-3_google_places_43e74b6e.jpg', // Andaman — Port Blair, Havelock & Neil, 4N/5D
  '6ab0f048569cbe4c2eb30bed': 'https://prayanaai.com/images/place-specific/ChIJ347nuvyUiDAR6xBlTbsfxMU/img-1_google_places_4f6ba694.jpg', // Andaman — Port Blair, Havelock & Neil, 5N/6D
  '6ab0f049569cbe4c2eb30d2d': 'https://prayanaai.com/images/place-specific/ChIJQ9uyAPiJjzARehhncarEU8w/img-1_google_places_3f52bdf6.jpg', // Andaman — Port Blair, Havelock, Neil & Baratang, 6N/7D
  '6ab0f049569cbe4c2eb30d9d': 'https://prayanaai.com/images/destination-galleries/andaman-islands/chidiya-tapu-bird-island/gallery-1_google_places_7f98fb7f.jpg', // Andaman — Three islands with two Havelock nights, 6N/7D
  '6ab0f049569cbe4c2eb30e7a': 'https://prayanaai.com/images/destination-galleries/andaman-islands/netaji-subhash-chandra-bose-statue/gallery-10_google_places_e1b85c06.jpg', // Andaman — Three islands, Baratang & Elephant Beach, 7N/8D
  '6a90218bc4e8da5713be4002': 'https://prayanaai.com/images/place-specific/ChIJ78WE4YQHmjkRrDiW3mvjxF0/img-1_google_places_839d5f31.jpg', // At Rama's Doorstep — 3N/4D
  '6a8fd6df6dcd6631c2d592a3': 'https://prayanaai.com/images/place-specific/ChIJYatLBZYLmjkRNG3fPZ-GQZc/img-1_google_places_0fab6b8c.jpg', // Ayodhya Pilgrimage — 1N/2D (1N Ayodhya)
  '6a8fd6df6dcd6631c2d592b6': 'https://prayanaai.com/images/place-specific/ChIJi3ODR1WtkDkRLErQ_2yj90o/img-1_google_places_805e4ece.jpg', // Ayodhya Pilgrimage — 2N/3D (2N Ayodhya)
  '6a90218cc4e8da5713be40d0': 'https://prayanaai.com/images/place-specific/ChIJGcAZFSsW8TkRNtBiC7_pjNs/img-1_google_places_ba0b0b12.jpg', // Baidyanath & the Ancestors — 3N/4D
  '6a8d554db9b54815cd9ead55': 'https://prayanaai.com/images/place-specific/ChIJq0hlXrlD0i0Rfk6tORob1VY/img-1_google_places_a3f91677.jpg', // Beaches of Bali — 4N/5D (4N Kuta)
  '6a8d1fef041b17122a01facd': 'https://prayanaai.com/images/place-specific/ChIJT5uBZwYeDTkRuJ11YPGVSYM/img-1_google_places_85daf277.jpg', // Best Of Golden Triangle — 5N/6D
  '6a8d1ff0041b17122a01fbdf': 'https://prayanaai.com/images/place-specific/ChIJH4TRinndPzkR1rmo_T4WVpM/img-1_google_places_48965d63.jpg', // Best Of Rajasthan — 7N/8D
  '6a8d1fee041b17122a01fa9d': 'https://prayanaai.com/images/destination-galleries/jaipur/garh-ganesh-temple/gallery-4_google_places_4d0eef27.jpg', // Best Of Wildlife — 4N/5D
  '6a9fce77ec3f701d65f985b6': 'https://prayanaai.com/images/place-specific/ChIJXaWjerrr4TkRjhI6sNJhzOo/img-1_google_places_da5d325d.jpg', // Bhutan Group Departure — Phobjikha, Punakha & Paro, 7N/8D
  '6a9ec24f38ea15e35104d7cf': 'https://prayanaai.com/images/place-specific/ChIJ73ADDDvd4TkRdwxU68ERGc0/img-1_google_places_6b642755.jpg', // Bhutan Group Departure — Thimphu, Punakha & Paro, 6N/7D
  '6a9ec24f38ea15e35104d7d0': 'https://prayanaai.com/images/place-specific/ChIJ_22CYY2T4TkRNwV5KkbtOl0/img-1_google_places_865e4638.jpg', // Bhutan Unhurried: Thimphu, Punakha & Paro — 6N/7D
  '6a85f2a2a2a07fc81df9f3c7': 'https://prayanaai.com/images/place-specific/ChIJlU318Zfn4TkRa1IZdwqDclk/img-1_google_places_5dd6b0a1.jpg', // Bhutan for Two — Punakha Valley & Chimi Lhakhang
  '6a85f2a2a2a07fc81df9f414': 'https://prayanaai.com/images/place-specific/ChIJW7B8dpeW4TkRhl7MbL29joE/img-1_google_places_b5a4c87e.jpg', // Bhutan with Kids — Takin Reserve & Crocodile Park
  '6a844ef64d8a64d7325ff23c': 'https://prayanaai.com/images/place-specific/ChIJRVgaqTHL4zkRmdsr4ENDBws/img-1_google_places_50057476.jpg', // Bhutan with Punakha — 5 Nights 6 Days
  '6a9ec24f38ea15e35104d7d1': 'https://prayanaai.com/images/place-specific/ChIJuzZCrq114TkRsQBU-bxErp0/img-1_google_places_fbf418e4.jpg', // Bhutan: Tiger's Nest, Punakha & Chele La — 7N/8D
  '6a844ef64d8a64d7325ff2a3': 'https://prayanaai.com/images/destination-galleries/punakha/khamsum-yulley-namgyal-chorten/gallery-1_google_places_8d74f4a4.jpg', // Blissful Bhutan — 7 Nights 8 Days
  '6a8fd6de6dcd6631c2d591d9': 'https://prayanaai.com/images/place-specific/ChIJhwmDWVgs8zkR5Xh4pcDJ0fI/img-1_google_places_fc33a403.jpg', // Bodhgaya Pilgrimage — 2N/3D (2N Bodhgaya)
  '6a8d1ff2041b17122a01fdde': 'https://prayanaai.com/images/place-specific/ChIJ2z5nXKn2BDkRvx4G2hViwJs/img-1_google_places_20baa08a.jpg', // Chandigarh Shimla - Manali — 6N/7D from Chandigarh
  '6a8c10ca35dcb1116bc21360': 'https://prayanaai.com/images/destination-galleries/haridwar/adventure-trek-to-neel-dhara-waterfall-haridwar/gallery-1_google_places_8faf4132.jpg', // Char Dham Yatra with South Indian Food — 11N/12D from Delhi
  '6a8c10ca35dcb1116bc21334': 'https://prayanaai.com/images/place-specific/ChIJ5ag2xx-MpzkR75QOCiSXnLE/img-1_google_places_292a2689.jpg', // Char Dham Yatra — 11N/12D from Delhi
  '6a8c10ca35dcb1116bc2130d': 'https://prayanaai.com/images/place-specific/ChIJSZtcEE2bCDkRzOjSLzrGJ5k/img-1_google_places_b00d91ab.jpg', // Char Dham Yatra — 9N/10D from Haridwar
  '6a8d1ff0041b17122a01fc19': 'https://prayanaai.com/images/place-specific/ChIJ1eik9beNQTkRBokzkx3rw5E/img-1_google_places_1839faef.jpg', // Colors Of Rajasthan — 8N/9D
  '6a8d1ff2041b17122a01fdfa': 'https://prayanaai.com/images/place-specific/ChIJfZldfZN4BTkRWPIZfRfwzZ4/img-1_google_places_4fcbe602.png', // Delhi Shimla Manali - Chandigarh — 6N/7D from Delhi
  '6a8d1ff3041b17122a01fe50': 'https://prayanaai.com/images/destination-galleries/delhi/sanjay-van/gallery-1_google_places_d5446741.jpg', // Delhi Shimla Manali — 7N/8D from Delhi
  '6a8fd6df6dcd6631c2d591f3': 'https://prayanaai.com/images/place-specific/ChIJu6J_9lsf8TkRpL7Ulfy2sTk/img-1_google_places_cee7b6b4.jpg', // Deoghar Pilgrimage — 2N/3D (2N Deoghar)
  '6a8d1ff0041b17122a01fbfd': 'https://prayanaai.com/images/place-specific/ChIJ97NXLfqMQTkRcb6AeFAk0Mw/img-1_google_places_4fd82986.png', // Desert Circuit — 7N/8D
  '6a8d1fee041b17122a01fa82': 'https://prayanaai.com/images/place-specific/ChIJG4vXZTu8RzkRxaF_F1IARKU/img-1_google_places_52202295.jpg', // Desert Dusk — 4N/5D
  '6a8d1ff2041b17122a01fdc4': 'https://prayanaai.com/images/destination-galleries/khajjiar/pine-forest-trail/gallery-1_google_places_60e25f96.jpg', // Dharamshala Dalhousie - Amritsar — 5N/6D from Amritsar
  '6a8d1ff2041b17122a01fe16': 'https://prayanaai.com/images/destination-galleries/khajjiar/khajjiar-nature-park/gallery-5_google_places_4ff86d57.jpg', // Dharamshala Dalhousie - Amritsar — 6N/7D from Amritsar
  '6a8d1ff2041b17122a01fd90': 'https://prayanaai.com/images/destination-galleries/dharamshala/dharamshala-tea-garden/gallery-1_google_places_d8c21012.jpg', // Dharashala Dalhousie — 4N/5D from Amritsar
  '6a8c10ca35dcb1116bc212ed': 'https://prayanaai.com/images/place-specific/ChIJQTWd8RlHCTkR47b9MveMQ4c/img-1_google_places_d5a3799d.jpg', // Do Dham Yatra — Kedarnath & Badrinath, 5N/6D from Haridwar
  '6a90218dc4e8da5713be4116': 'https://prayanaai.com/images/place-specific/ChIJW7msJKukVjkRwNBp9iCCIZc/img-1_google_places_d4605cf9.jpg', // Dwarka, Somnath & the Gir Lions — 6N/7D
  '6a8d1ff0041b17122a01fc78': 'https://prayanaai.com/images/destination-galleries/udaipur/gulab-bagh-and-zoo/gallery-5_google_places_17d12f28.jpg', // Exotic Rajasthan — 9N/10D
  '6a90218cc4e8da5713be40ee': 'https://prayanaai.com/images/place-specific/ChIJYSaaFQDP5zsR8AgkC1E0ipE/img-1_google_places_23350540.jpg', // Five Jyotirlingas of Maharashtra — 5N/6D
  '6a90218bc4e8da5713be402b': 'https://prayanaai.com/images/place-names/varanasi/shri-kashi-vishwanath-temple/img-1_google_places_5927f546.jpg', // Ganga & the Sangam — 3N/4D
  '6a8d1fef041b17122a01fae7': 'https://prayanaai.com/images/place-specific/ChIJlXJ26RuxbTkR0qsToxFP05c/img-1_google_places_64dfdc29.jpg', // Glory Of Rajasthan — 5N/6D
  '6a8d6338b9b54815cd9ead5b': 'https://prayanaai.com/images/place-specific/ChIJaXD1f0yxbTkRvquNoSkESuk/img-1_google_places_8350ea0d.jpg', // Golden Triangle 4 Nights – Delhi 1N Agra 1N Jaipur 2N
  '6a8d1fee041b17122a01fab4': 'https://prayanaai.com/images/place-specific/ChIJbf8C1yFxdDkR3n12P4DkKt0/img-1_google_places_5595126b.jpg', // Golden Triangle — 4N/5D
  '6a9175df18962dabd920f082': 'https://prayanaai.com/images/place-specific/ChIJtbCmiuA-CDkRAu4Clouuvds/img-1_google_places_ac225757.jpg', // Golden Triangle — Delhi, Agra & Jaipur, 4N/5D
  '6a8d1ff3041b17122a01fed4': 'https://prayanaai.com/images/place-specific/ChIJNRn1ZzuHBDkRv1r-DUU_G3E/img-1_google_places_bff02de0.jpg', // Himachal — 10N/11D from Delhi
  '6a8d1ff3041b17122a01fef8': 'https://prayanaai.com/images/place-specific/ChIJFRoiVP19GTkRD7qrH7mPMTk/img-1_google_places_111bb039.jpg', // Himachal — 11N/12D from Delhi
  '6a8d1ff3041b17122a01ff1e': 'https://prayanaai.com/images/place-specific/ChIJX2_Rbgu0bTkR-wPc1ueFLpA/img-1_google_places_b32a746d.png', // Himachal — 12N/13D from Delhi
  '6a8d1ff3041b17122a01fe8e': 'https://prayanaai.com/images/place-specific/ChIJrRV6svB-BDkRa8bv72V-3b8/img-1_google_places_cfcf4190.jpg', // Himachal — 9N/10D from Delhi
  '6a8d1ff3041b17122a01feb1': 'https://prayanaai.com/images/destination-galleries/delhi/shri-digambar-jain-lal-mandir/gallery-3_google_places_c48a8fa2.jpg', // Himachal — 9N/10D from Delhi — Deluxe (3-star)
  '6a85f2a2a2a07fc81df9f461': 'https://prayanaai.com/images/place-specific/ChIJhXij2WV34TkR2gNf0Bstwes/img-1_google_places_5c2ae9a1.jpg', // Himalayan Photo Trail — Chele La & Dochula
  '6a8d1fef041b17122a01fb8a': 'https://prayanaai.com/images/place-specific/ChIJTcTlxbsnbjkR9f_M6V-8qGo/img-1_google_places_755952c5.jpg', // Historical Splendour — 7N/8D
  '6a8fd6de6dcd6631c2d591b7': 'https://prayanaai.com/images/place-specific/ChIJP4WlJf69YjkRDfmVMamd7LI/img-1_google_places_047a1141.jpg', // Indore Pilgrimage — 4N/5D (1N Indore · 2N Ujjain · 1N Omkare
  '6a8d6338b9b54815cd9ead59': 'https://prayanaai.com/images/place-specific/ChIJ-w3Sy1qwbTkRK34UR2ffIWI/img-1_google_places_bdc6b87b.jpg', // Jaipur 2Nights Ranthambore 1Night
  '6a8d6338b9b54815cd9ead58': 'https://prayanaai.com/images/place-specific/ChIJxUfgi0GxbTkR5Vqeib76O00/img-1_google_places_d71f42db.jpg', // Jaipur 3 Nights
  '6a8d1ff1041b17122a01fcdd': 'https://prayanaai.com/images/place-specific/ChIJm8RPaUr9DDkRDBt4YsluSqI/img-1_google_places_41ef8c52.jpg', // Journey To Empire — 14N/15D
  '6a87a2c7c926dfe76ecec73d': 'https://prayanaai.com/images/place-specific/ChIJs0f0juqd4TkRFlvYf8e2LtU/img-1_google_places_1a58e6ad.jpg', // Journey to Druk-Yul — 5N/6D
  '6a90218bc4e8da5713be3fee': 'https://prayanaai.com/images/places/varanasi/dashashwamedh-ghat/google_places_60181a2b.jpg', // Kashi Calling — 2N/3D
  '6a9f63ce147473bb9fb3d0fb': 'https://prayanaai.com/images/places/assi-ghat-varanasi-uttar-pradesh/assi-ghat/google_places_e0376882.jpg', // Kashi Soul Journey — Varanasi Group Tour, 2N/3D
  '6ac115082ac047c8c6f3dde0': 'https://prayanaai.com/package-images/6ac115082ac047c8c6f3dde0-1791038728858-0.jpg', // Kashmir, Vaishno Devi and Amritsar 7N/8D Group Departure
  '6a85f4a9b3b563da7dc9909a': 'https://prayanaai.com/images/place-specific/ChIJ_6eLjQ0cUjAR7kXSfRh6n60/img-1_google_places_5980887b.jpg', // Krabi Rainforest & Emerald Pool — Phuket Escape
  '6a90218dc4e8da5713be412a': 'https://prayanaai.com/images/place-specific/ChIJt-NtJuZvczkRLHD5PvBPBng/img-1_google_places_ba082096.jpg', // Krishna's Braj & the Taj — 2N/3D
  '6a90218cc4e8da5713be40b4': 'https://prayanaai.com/images/place-specific/ChIJ____ODZ0YzkRIswTvdHkJDA/img-1_google_places_bd4988d7.jpg', // Mahakal & the Om Island — 2N/3D
  '6a8d1ff1041b17122a01fd32': 'https://prayanaai.com/images/destination-galleries/manali-himachal-pradesh-india/hadimba-temple/gallery-1_google_places_9915d3e4.jpg', // Manali — 3N/4D from Chandigarh
  '6a8d1ff1041b17122a01fd48': 'https://prayanaai.com/images/place-specific/ChIJLYZtvoyHBDkRZXx3G1GuL5g/img-1_google_places_ee5721ec.jpg', // Manali — 3N/4D from Delhi
  '6aa77b8b5b3f924c7abbc6bc': 'https://prayanaai.com/images/places/manali/solang-valley/google_places_8fe30314.jpg', // Manali, Solang, Kullu, Kasol & Manikaran — Group Departure, 
  '6a8c03a7184a6b83691f8ae7': 'https://prayanaai.com/images/place-specific/ChIJRYMSeKwe2jERAR2QXVU39vg/img-1_google_places_83de6b8d.jpg', // Marvelous Singapore — 4 Nights 5 Days
  '6a8d1fef041b17122a01fb01': 'https://prayanaai.com/images/place-specific/ChIJr6cur5m2bTkRWIDcK9acl30/img-1_google_places_49aecfa1.jpg', // Marwar Journey — 6N/7D
  '6a87a2c7c926dfe76ecec783': 'https://prayanaai.com/images/place-specific/ChIJvUS_mD5DXzcR83RXkb-h6Mw/img-1_google_places_e219e3f3.jpg', // Mystical Bhutan: Gangtey Valley & Paro — 6N/7D
  '6a844ef64d8a64d7325ff271': 'https://prayanaai.com/images/destination-galleries/bhutan/zangto-pelri-lhakhang-paro/gallery-1_google_places_febb0759.jpg', // Mystical Bhutan: Thimphu, Punakha & Paro — 6N/7D
  '6a90218bc4e8da5713be4015': 'https://prayanaai.com/images/place-specific/ChIJmUns1JX9mzkRytww-8MltFg/img-1_google_places_ed6378d6.jpg', // Nawabs & Nirvana — 3N/4D
  '6a8fe167b9b54815cd9eaee4': 'https://prayanaai.com/images/place-specific/ChIJN-ExLSSnGToR4XGUD3ZDtqc/img-1_google_places_21faee6c.jpg', // Odisha 2N/3D — Puri, Bhubaneswar, Chilika, Konark
  '6a8fe167b9b54815cd9eaee3': 'https://prayanaai.com/images/place-specific/ChIJ9-vtYPPyGToRi_1UIkJDY78/img-1_google_places_a9f2d85a.jpg', // Odisha 3N/4D — Bhubaneswar, Puri, Chilika, Konark
  '6a8fe167b9b54815cd9eaee5': 'https://prayanaai.com/images/place-specific/ChIJr4bjv7jGGToRSH2cY4QsBY8/img-1_google_places_92707dc6.jpg', // Odisha 3N/4D — Puri, Bhubaneswar, Chilika, Konark
  '6a8fe168b9b54815cd9eaee6': 'https://prayanaai.com/images/place-specific/ChIJB8j_yCanGToRzaJWlPhFKCE/img-1_google_places_f0ce247f.jpg', // Odisha 4N/5D — Bhubaneswar, Puri, Chilika, Konark
  '6a8fe168b9b54815cd9eaee7': 'https://prayanaai.com/images/place-specific/ChIJv5uBl6DyGToRRzIeOcqDme0/img-1_google_places_31cefb6c.jpg', // Odisha 5N/6D — Gopalpur, Puri, Konark, Barkul
  '6a8fe168b9b54815cd9eaee8': 'https://prayanaai.com/images/place-specific/ChIJuQY2feunGToROLU34Uf4e2Y/img-1_google_places_d7902b38.jpg', // Odisha 6N/7D — Bhubaneswar, Bhitarkanika, Puri, Chilika
  '6a8fe168b9b54815cd9eaee9': 'https://prayanaai.com/images/place-specific/ChIJX6-E-rMZIzoRJfpXk2Uz9Rw/img-1_google_places_1608fd6f.jpg', // Odisha 8N/9D — Gopalpur, Bhubaneswar, Puri, Konark
  '6a8d1ff0041b17122a01fbc3': 'https://prayanaai.com/images/place-specific/ChIJ1wfbH4LVXDkRq9i1wiR08HY/img-1_google_places_94671c4d.jpg', // Pearls Of Rajasthan — 7N/8D
  '6a85f4a9b3b563da7dc9906e': 'https://prayanaai.com/images/place-specific/ChIJqbmrMlEhTjARQg_d-runMvI/img-1_google_places_e24af822.jpg', // Phi Phi & Maya Bay — Island Hopping from Phuket
  '6a8d1fee041b17122a01fa2c': 'https://prayanaai.com/images/destination-galleries/pushkar/karni-mata-temple-rat-temple-deshnoke/gallery-1_google_places_c167ce6f.jpg', // Pink City Pulse — 3N/4D
  '6a8d6338b9b54815cd9ead5c': 'https://prayanaai.com/images/place-specific/ChIJ97NXLfqMQTkRcb6AeFAk0Mw/img-1_google_places_be64a4de.jpg', // Rajasthan 4 Nights - (Jodhpur 2N – Jaisalmer 2N)
  '6a8d6338b9b54815cd9ead5d': 'https://prayanaai.com/images/place-specific/ChIJ5z9VQWDlZzkR0M2GaISW798/img-1_google_places_753d25da.jpg', // Rajasthan 5 Nights - (Jaipur 2N – Ajmer / Pushkar 1N – Udaip
  '6a8d6339b9b54815cd9ead5e': 'https://prayanaai.com/images/place-specific/ChIJ1eik9beNQTkRBokzkx3rw5E/img-1_google_places_dfb2098d.jpg', // Rajasthan 6 Nights: Jaipur 2N + Jodhpur 2N + Udaipur 2N
  '6a8d6339b9b54815cd9ead5f': 'https://prayanaai.com/images/place-specific/ChIJjVnlsYfdPzkRaIckuKQ1zKM/img-1_google_places_d77ba583.jpg', // Rajasthan 7 Nights: 2N Jaipur, 1N Bikaner, 1N Jaisalmer tent
  '6a8d6339b9b54815cd9ead60': 'https://prayanaai.com/images/place-specific/ChIJgeJXTN9KbDkRCS7yDDrG4Qw/img-1_google_places_73470c33.jpg', // Rajasthan 8 Nights – Jaipur 2N - Pushkar 1N - Jodhpur 1N - M
  '6a9175df18962dabd920f07b': 'https://prayanaai.com/images/destination-galleries/chittorgarh-india/chittorgarh/gallery-2_google_places_e2a5e937.jpg', // Rajasthan Classic — Jaipur, Jodhpur & Udaipur, 4N/5D
  '6a8d1fef041b17122a01fb55': 'https://prayanaai.com/images/destination-galleries/jodhpur/chamunda-mata-temple/gallery-10_google_places_a089205b.jpg', // Rajasthan Delight — 6N/7D
  '6a9175df18962dabd920f07c': 'https://prayanaai.com/images/destination-galleries/ajmer/adhai-din-ka-jhonpra/gallery-4_google_places_55ba5e59.jpg', // Rajasthan Desert Classic — Jaipur, Jodhpur & Jaisalmer, 4N/5
  '6a9175e018962dabd920f085': 'https://prayanaai.com/images/place-specific/ChIJ7XFhiCK9RzkRcxk-ksQHpdQ/img-1_google_places_2f1b1982.jpg', // Rajasthan Desert Trail — dunes, forts and camps, 6N/7D
  '6a9175df18962dabd920f07d': 'https://prayanaai.com/images/destination-galleries/jaisalmer/akal-wood-fossil-park/gallery-2_google_places_acf8a56e.jpg', // Rajasthan Grand Circuit — Jaipur, Bikaner & Jaisalmer, 7N/8D
  '6a8d1fee041b17122a01fa68': 'https://prayanaai.com/images/destination-galleries/udaipur/sunrise-sajjangarh-skywalk-udaipur/gallery-1_google_places_0d508009.jpg', // Rajasthan Heaven — 4N/5D
  '6a9175df18962dabd920f07f': 'https://prayanaai.com/images/destination-galleries/chittorgarh/rani-mahal-padminis-palace-complex/gallery-10_google_places_fc7af8b9.jpg', // Rajasthan Leopard Trail — Jodhpur & Jawai, 6N/7D
  '6a9175df18962dabd920f080': 'https://prayanaai.com/images/destination-galleries/jaipur-railway-station/galtaji-temple-monkey-temple/gallery-1_google_places_67168897.jpg', // Rajasthan Pilgrim Trail — Ajmer, Pushkar & Jodhpur, 6N/7D
  '6a9175df18962dabd920f07e': 'https://prayanaai.com/images/place-specific/ChIJ-w3Sy1qwbTkRK34UR2ffIWI/img-1_google_places_34f86b23.jpg', // Rajasthan Sacred Circuit — Jaipur, Ajmer & Pushkar, 6N/7D
  '6a9175e018962dabd920f086': 'https://prayanaai.com/images/place-specific/ChIJRfyMZDgNaDkRFNPbouG7Jys/img-1_google_places_5b334396.jpg', // Rajasthan Temple Trail — Pushkar, Nathdwara & Ranakpur, 6N/7
  '6a9175df18962dabd920f083': 'https://prayanaai.com/images/destination-galleries/udaipur/maharana-pratap-memorial-moti-magri/gallery-3_google_places_7b496b3d.jpg', // Rajasthan Wildlife Safari — Ranthambore, Udaipur & Jawai, 7N
  '6a90218bc4e8da5713be406c': 'https://prayanaai.com/images/destination-galleries/ayodhya/guptar-ghat/gallery-1_google_places_caa41944.jpg', // Rama to Shiva — 4N/5D
  '6a9175df18962dabd920f081': 'https://prayanaai.com/images/destination-galleries/jaipur/museum-of-legacies/gallery-1_google_places_0a30050c.jpg', // Ranthambore Tiger Safari — from Jaipur, 3N/4D
  '6a8d1ff0041b17122a01fc56': 'https://prayanaai.com/images/place-specific/ChIJ1adZBmTlZzkRDqvq-navV5I/img-1_google_places_1a96e2ee.jpg', // Royal Journey — 9N/10D
  '6a8d1ff1041b17122a01fc98': 'https://prayanaai.com/images/place-specific/ChIJwU6-XCLlZzkRF9tOLAfJoHI/img-1_google_places_6cbe5b58.png', // Royal Kingdom — 10N/11D
  '6a8d1fee041b17122a01fa4b': 'https://prayanaai.com/images/destination-galleries/chittorgarh/gaumukh-reservoir/gallery-6_google_places_c105628d.jpg', // Royal Lakend — 3N/4D
  '6a8d1fef041b17122a01fb70': 'https://prayanaai.com/images/destination-galleries/mount-abu/trevors-tank-crocodile-park/gallery-9_google_places_59cf22e6.jpg', // Royal Lakend — 6N/7D
  '6a8d1ff0041b17122a01fc37': 'https://prayanaai.com/images/place-specific/ChIJpQvTG0uxbTkRDLLMHlNdDoY/img-1_google_places_44f61f31.jpg', // Royal Rajasthan — 8N/9D
  '6a9175df18962dabd920f084': 'https://prayanaai.com/images/destination-galleries/ajmer/nasiyan-jain-temple-red-temple/gallery-9_google_places_ea4f56ae.jpg', // Rural Rajasthan — Mandawa, Khimsar & Bishnoi villages, 6N/7D
  '6a90218cc4e8da5713be407c': 'https://prayanaai.com/images/place-specific/ChIJL5PJGPIujjkRA39qi6yNiKw/img-1_google_places_c697d489.jpg', // Sangam, Sarayu & Ganga — 4N/5D
  '6a90218bc4e8da5713be404a': 'https://prayanaai.com/images/place-specific/ChIJwQzUx7kHmjkRFWocXybBkZQ/img-1_google_places_1e7b549d.jpg', // Sarayu to Gomti — 4N/5D
  '6a8d1ff0041b17122a01fba7': 'https://prayanaai.com/images/place-specific/ChIJF1XWaPbYcTkRJcm6YIv3uW4/img-1_google_places_ea5f7e77.jpg', // Shades Of Culture — 7N/8D
  '6a8d1ff2041b17122a01fda9': 'https://prayanaai.com/images/destination-galleries/hampta-pass-trek-himachal-pradesh-kullu-lahaul-tre/sethan-village/gallery-6_google_places_02423387.jpg', // Shimla - Manali — 5N/6D from Delhi
  '6a8d1ff2041b17122a01fe31': 'https://prayanaai.com/images/place-specific/ChIJv0maP7CXHDkR2oIKucfoBJ0/img-1_google_places_ffc6d0fd.jpg', // Shimla Manali Dharamshala Dalhousie — 7N/8D from Chandigarh
  '6a8d1ff3041b17122a01fe6d': 'https://prayanaai.com/images/place-specific/ChIJB8fG8dRWGzkRvv_Pib1Xkzw/img-1_google_places_a127adc6.jpg', // Shimla Manali Dharamshala Dalhousie — 8N/9D from Delhi
  '6a8d1ff1041b17122a01fd5e': 'https://prayanaai.com/images/destination-galleries/manali/kempegowda-international-airport-bengaluru-manali/gallery-1_google_places_8675a5e9.jpg', // Shimla Manali — 4N/5D from Chandigarh
  '6a8d1ff2041b17122a01fd77': 'https://prayanaai.com/images/place-specific/ChIJp3IklMB_AzkRnVpxv3LS0is/img-1_google_places_8cf961ef.jpg', // Shimla Manali — 4N/5D from Delhi
  '6a8d1ff1041b17122a01fd05': 'https://prayanaai.com/images/destination-galleries/shimla/sidh-baba-ka-mandir/gallery-4_google_places_d5d0eb03.jpg', // Shimla — 2N/3D from Chandigarh
  '6a8d1ff1041b17122a01fd1b': 'https://prayanaai.com/images/destination-galleries/shimla/reserve-forest-sanctuary/gallery-4_google_places_eae44f16.jpg', // Shimla — 2N/3D from Delhi
  '6a8beb5e89927705c05d9692': 'https://prayanaai.com/images/destination-galleries/singapore/changi-airport-singapore/gallery-1_google_places_8c75bf53.jpg', // Singapore Basics & Classics — 3 Nights 4 Days
  '6a8c03a7184a6b83691f8ab5': 'https://prayanaai.com/images/place-specific/ChIJ9xUuiNcT2jER49FS2OpE8W8/img-1_google_places_2dd3e85c.jpg', // Singapore Exotic — 3 Nights 4 Days
  '6a8c03a7184a6b83691f8acd': 'https://prayanaai.com/images/place-specific/ChIJMxZ-kwQZ2jERdsqftXeWCWI/img-1_google_places_64e02578.jpg', // Singapore Explorer Classic — 4 Nights 5 Days
  '6a8c03a7184a6b83691f8a9d': 'https://prayanaai.com/images/place-specific/ChIJQ6MVplUZ2jERn1LmNH0DlDA/img-1_google_places_605069a4.jpg', // Singapore Great Value — 3 Nights 4 Days
  '6a8beb5e89927705c05d96b2': 'https://prayanaai.com/images/destination-galleries/bird-paradise/bird-paradise-singapore-famous-landmark-tourism/gallery-1_google_places_dcae020a.jpg', // Singapore Premier — 4 Nights 5 Days
  '6a8c03a7184a6b83691f8b02': 'https://prayanaai.com/images/place-specific/ChIJ_6SSVDUb2jERZzS4PfvOSp0/img-1_google_places_81852eb5.jpg', // Singapore Solo Exploration — 3 Nights 4 Days
  '6a8c03a8184a6b83691f8b19': 'https://prayanaai.com/images/place-specific/ChIJA5LATO4Z2jER111V-v6abAI/img-1_google_places_47e5fd11.jpg', // Singapore with Genting Dream Cruise — 5 Nights 6 Days
  '6a8d1fef041b17122a01fb1c': 'https://prayanaai.com/images/place-specific/ChIJJ6cbdiLdazkRd5shyEnqla8/img-1_google_places_d92ae408.jpg', // Spiritual Rajasthan — 6N/7D
  '6a8d1fef041b17122a01fb38': 'https://prayanaai.com/images/place-specific/ChIJb0g7jNu8czkRe2ux2UUwQ-E/img-1_google_places_44dad42d.jpg', // Spiritual Triangle — 6N/7D
  '6aa79e0c2a6e17890bc6e24e': 'https://prayanaai.com/images/place-specific/ChIJ17pxZXqmBjkRZgyLKI02-So/img-1_google_places_bc12f76f.jpg', // Spiti Circuit with Chandratal — Overland Expedition, 6N/7D
  '6a90218cc4e8da5713be40c2': 'https://prayanaai.com/images/place-specific/ChIJ1TKvQWxltTsRY-HCuYTNdRg/img-1_google_places_87de4e89.jpg', // Srisailam & Hyderabad — 3N/4D
  '6a85bf88d65dacd20ee27ab5': 'https://prayanaai.com/images/destination-galleries/bangkok/talad-noi-little-china-town/gallery-1_google_places_e9d2f81c.jpg', // Thailand 3N/4D — Pattaya & Bangkok
  '6a85bf88d65dacd20ee27b03': 'https://prayanaai.com/images/place-specific/ChIJN9ny3FaZAjERXwttGIQgYCs/img-1_google_places_69b88d87.jpg', // Thailand 4N/5D — Pattaya & Bangkok
  '6a85bf88d65dacd20ee27b4f': 'https://prayanaai.com/images/destination-galleries/krabi/wat-phra-nang-inn/gallery-1_google_places_e890d99e.jpg', // Thailand 4N/5D — Phuket & Krabi
  '6a8d5b81b9b54815cd9ead56': 'https://prayanaai.com/images/place-specific/ChIJWaoiBdmY4jAReVIX1maq_-I/img-1_google_places_ec179a37.jpg', // Thailand Fixed Departure — 3N Pattaya, 1N Bangkok (Ex-Delhi)
  '6a9f55b9d2cb4d9df124a91d': 'https://prayanaai.com/images/place-specific/ChIJYSMtg7svUDARhklKwhnTa48/img-1_google_places_203847c0.jpg', // Thailand Fixed Departure — Phuket & Krabi, 4N/5D ex Delhi
  '6a8c4266a431fabf4e156292': 'https://prayanaai.com/images/destination-galleries/krabi/thara-park/gallery-1_google_places_3c64ec70.jpg', // Thailand for Two — Maya Bay & Krabi Sunsets
  '6a85f4a9b3b563da7dc990c7': 'https://prayanaai.com/images/place-specific/ChIJc50ygA1jHTERbHsyFbmUFV0/img-1_google_places_f9c9265d.jpg', // Thailand with Kids — Safari World & Coral Island
  '6a90218cc4e8da5713be408d': 'https://prayanaai.com/images/place-names/varanasi/sarnath/img-1_google_places_3761abb8.jpg', // The Complete Pilgrimage — 6N/7D
  '6a87a2c7c926dfe76ecec6f1': 'https://prayanaai.com/images/destination-galleries/national-museum-of-indonesia-indonesia/national-museum-of-indonesia/gallery-1_google_places_5327e229.jpg', // The Essence of Bhutan — 4N/5D
  '6a90218bc4e8da5713be405a': 'https://prayanaai.com/images/place-specific/ChIJJf_sIp1RmTkRAVvUUecSCBs/img-1_google_places_e6b91847.jpg', // The Grand Uttar Pradesh Circuit — 4N/5D
  '6a90218dc4e8da5713be4144': 'https://prayanaai.com/images/place-specific/ChIJwbAghgu0bTkRYHt9ATEVgEQ/img-1_google_places_9ed9410a.jpg', // The Pink City & Pushkar — 3N/4D
  '6a90218bc4e8da5713be403a': 'https://prayanaai.com/images/place-names/varanasi/subah-e-banaras/img-1_google_places_015b6ddc.jpg', // Two Holy Cities — 4N/5D
  '6a8d6338b9b54815cd9ead5a': 'https://prayanaai.com/images/place-specific/ChIJDeozEPSgaDkRgmNyjQgj-U4/img-1_google_places_fa56f13b.jpg', // Udaipur 3 Nights
  '6a8fd6df6dcd6631c2d5928e': 'https://prayanaai.com/images/place-specific/ChIJ--qBEmMhjjkRHj1t2QGZTJw/img-1_google_places_7163c9f2.jpg', // Varanasi Pilgrimage — 3N/4D (3N Varanasi)
  '6a8fd6df6dcd6631c2d5920c': 'https://prayanaai.com/images/place-specific/ChIJ4fkMYx4ujjkRbpY4Imyrs6s/img-1_google_places_523d620b.jpg', // Varanasi Pilgrimage — 4N/5D (2N Varanasi · 1N Prayagraj · 1N
  '6a8fd6df6dcd6631c2d59242': 'https://prayanaai.com/images/place-specific/ChIJFXPAawMujjkRC5QIcjZmjNU/img-1_google_places_0e63c035.jpg', // Varanasi Pilgrimage — 4N/5D (2N Varanasi · 2N Ayodhya)
  '6a8fd6df6dcd6631c2d59228': 'https://prayanaai.com/images/place-specific/ChIJdetsOR4ujjkRwWBAOqIv46k/img-1_google_places_6b7aa51f.png', // Varanasi Pilgrimage — 5N/6D (2N Varanasi · 1N Prayagraj · 2N
  '6a8fd6df6dcd6631c2d59274': 'https://prayanaai.com/images/place-specific/ChIJpyZ5z7FKhTkRdngjV92Nkag/img-1_google_places_861e4dcc.jpg', // Varanasi Pilgrimage — 5N/6D (2N Varanasi · 2N Prayagraj · 1N
  '6a8fd6df6dcd6631c2d59259': 'https://prayanaai.com/images/place-specific/ChIJj6C7Q_6nhDkRUH0OGBigRP0/img-1_google_places_bbaa4fbe.jpg', // Varanasi Pilgrimage — 6N/7D (2N Varanasi · 2N Prayagraj · 2N
  '6a9f63d1147473bb9fb3d125': 'https://prayanaai.com/images/place-specific/ChIJ_1Oo-f4tjjkRExOTiTOucJ0/img-1_google_places_a3e13ac0.jpg', // Varanasi, Ayodhya, Mathura & Vrindavan — Group Tour, 5N/6D
  '6a9f63cf147473bb9fb3d109': 'https://prayanaai.com/images/place-specific/ChIJQ6hl8iQujjkR7gywfQ8hN60/img-1_google_places_18b36cf9.jpg', // Varanasi, Prayagraj & Ayodhya — Group Tour, 3N/4D
  '6a9f63d0147473bb9fb3d117': 'https://prayanaai.com/images/place-specific/ChIJdwjYS1ss8zkRlwyobygu3fg/img-1_google_places_5d95e9e0.jpg', // Varanasi, Prayagraj, Ayodhya & Bodhgaya — Group Tour, 5N/6D
  '6a9f55b9d2cb4d9df124a91e': 'https://prayanaai.com/images/place-specific/ChIJkU_pvCSrNTERr3_cwEHFoKA/img-1_google_places_1800b6cc.jpg', // Vietnam Fixed Departure — Halong, Hanoi, Da Nang & Ho Chi Mi
  '6a90218cc4e8da5713be40a0': 'https://prayanaai.com/images/place-specific/ChIJv_B5MM0HmjkR3Kk7siPoiVU/img-1_google_places_78769d9f.jpg', // Where Rama Walked & Buddha Sat — 6N/7D
  '6a90218cc4e8da5713be40df': 'https://prayanaai.com/images/place-specific/ChIJNRza64bvATsRL3U2O5svnYg/img-1_google_places_646165ea.jpg', // Where the Bridge Began — 3N/4D
};
