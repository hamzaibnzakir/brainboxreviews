var SPECS = {
"n01": {
"sc": [
[
"press",
0,
{}
]
],
"len": 40,
"mu": {
"style": "phonk",
"seed": 1,
"quiet": []
},
"pun": [
8,
16,
24
],
"t": [
[
0.0,
8.0,
"back",
"MORE SALES,|BIGGER|*BILL?*",
{
"an": "rise",
"at": [
0.0,
1.0,
2.0,
4.0
]
}
],
[
8.0,
16.0,
"back",
"$50 MORE|PER 300|ORDERS.",
{
"an": "slam"
}
],
[
16.0,
24.0,
"back",
"WE DON'T|COUNT YOUR|*ORDERS.*",
{
"an": "rise"
}
],
[
24.0,
32.0,
"back",
"{0>10,000>6}|ORDERS?|STILL *FREE.*",
{
"an": "flip",
"at": [
0.0,
1.0,
4.0,
5.0
]
}
],
[
32.0,
40,
"end",
{}
]
],
"fine": [
[
8.0,
16.0,
"Loox Convert: $49.99 a month covers 300 orders, then $50 per extra 300. Loox also has a free plan. Shopify App Store, 26 December 2026."
],
[
16.0,
32.0,
"Free plan: any number of orders, up to 30 review emails a day. Sample stars."
]
],
"end": 32.0
},
"n02": {
"sc": [
[
"steps",
0,
{}
]
],
"len": 40,
"mu": {
"style": "jersey",
"seed": 2,
"quiet": []
},
"pun": [
4,
8,
12,
24
],
"t": [
[
0.0,
4.0,
"back",
"REVIEW APPS|GO *UP.*",
{
"an": "drop"
}
],
[
4.0,
8.0,
"back",
"*$15*",
{
"an": "slam",
"H": 300.0
}
],
[
8.0,
12.0,
"back",
"*$49.99*",
{
"an": "slam",
"H": 300.0
}
],
[
12.0,
16.0,
"back",
"*$119*",
{
"an": "slam",
"H": 300.0
}
],
[
16.0,
20.0,
"back",
"*$299?!*",
{
"an": "slam",
"H": 300.0
}
],
[
20.0,
26.0,
"back",
"EVERY STEP|COSTS *MORE.*",
{
"an": "rise"
}
],
[
26.0,
32.0,
"back",
"OUR FIRST STEP|IS *FREE.*",
{
"an": "pop",
"at": [
0.0,
1.0,
2.0,
3.0
]
}
],
[
32.0,
40,
"end",
{}
]
],
"fine": [
[
4.0,
20.0,
"A month: Judge.me Awesome $15, Loox Convert $49.99, Okendo Growth $119, Okendo Power $299. All three also have free plans. Shopify App Store, 26 December 2026."
],
[
26.0,
32.0,
"Free plan: up to 30 review emails a day."
]
],
"end": 32.0
},
"n03": {
"sc": [
[
"parcel",
0,
{}
]
],
"len": 40,
"mu": {
"style": "glass",
"seed": 3,
"quiet": []
},
"pun": [
8,
16,
24
],
"t": [
[
0.0,
8.0,
"back",
"ORDERS IN.|*REVIEWS* OUT.",
{
"an": "rise",
"at": [
0.0,
1.0,
4.0,
5.0
]
}
],
[
8.0,
16.0,
"back",
"WE ASK FOR|THE REVIEW.",
{
"an": "flip"
}
],
[
16.0,
24.0,
"back",
"YOU PACK|THE NEXT *BOX.*",
{
"an": "drop"
}
],
[
24.0,
32.0,
"list",
[
"Asks by itself",
"Reminds once",
"Free plan"
],
{
"y": 1130.0
}
],
[
32.0,
40,
"end",
{}
]
],
"fine": [
[
24.0,
32.0,
"Free plan: up to 30 review emails a day. Sample reviews."
]
],
"end": 32.0
},
"n04": {
"sc": [
[
"locks",
0,
{}
]
],
"len": 40,
"mu": {
"style": "trap",
"seed": 1,
"quiet": []
},
"pun": [
0,
2,
4,
6,
8,
10,
12,
14
],
"t": [
[
0.0,
6.0,
"back",
"OFTEN|*LOCKED.*",
{
"an": "slam",
"at": [
0.0,
1.0,
2.0,
3.0
]
}
],
[
6.0,
16.0,
"back",
"*FREE* WITH|US.",
{
"an": "rise",
"at": [
0.0,
1.0,
2.0
]
}
],
[
16.0,
24.0,
"back",
"NO ORDER|*LIMIT.*",
{
"an": "flip"
}
],
[
24.0,
32.0,
"back",
"NO CARD.|JUST *INSTALL.*",
{
"an": "pop"
}
],
[
32.0,
40,
"end",
{}
]
],
"fine": [
[
0.0,
16.0,
"Q&amp;A is in paid plans on Judge.me and Okendo. Video reviews start at $49.99 on Loox. All three also have free plans. Shopify App Store, 26 December 2026."
],
[
16.0,
32.0,
"Free plan: any number of orders, up to 30 review emails a day."
]
],
"end": 32.0
},
"n05": {
"sc": [
[
"marble",
0,
{}
]
],
"len": 40,
"mu": {
"style": "glass",
"seed": 1,
"quiet": []
},
"pun": [
8,
16,
24
],
"t": [
[
0.0,
8.0,
"front",
"WATCH|YOUR ORDERS|TURN *GOLD.*",
{
"an": "slam",
"c": "plate"
}
],
[
8.0,
16.0,
"front",
"ORDER SHIPS.|WE ASK FOR|A *REVIEW.*",
{
"an": "slam",
"c": "plate"
}
],
[
16.0,
24.0,
"front",
"AGAIN.|AND AGAIN.|AND *AGAIN.*",
{
"an": "slam",
"c": "plate"
}
],
[
24.0,
32.0,
"front",
"YOU DO|*NOTHING.*",
{
"an": "slam",
"c": "plate"
}
],
[
32.0,
40,
"end",
{}
]
],
"fine": [
[
8.0,
32.0,
"Free plan: up to 30 review emails a day."
]
],
"end": 32.0
},
"n06": {
"sc": [
[
"tunnel",
0,
{}
]
],
"len": 40,
"mu": {
"style": "phonk",
"seed": 3,
"quiet": []
},
"pun": [
4,
8,
12,
16,
20,
24,
28
],
"t": [
[
0.0,
4.0,
"front",
"ZERO|REVIEWS?",
{
"an": "slam"
}
],
[
4.0,
8.0,
"front",
"ZERO|*TRUST.*",
{
"an": "slam"
}
],
[
8.0,
16.0,
"front",
"FIVE REVIEWS|CAN SELL|{0>270>4}%|*MORE.*",
{
"an": "slam",
"at": [
0.0,
1.0,
2.0,
4.0
]
}
],
[
16.0,
24.0,
"front",
"GET YOUR|FIRST *FIVE.*",
{
"an": "rise"
}
],
[
24.0,
32.0,
"front",
"THEN GET|THE NEXT|*FIVE HUNDRED.*",
{
"an": "flip"
}
],
[
32.0,
40,
"end",
{}
]
],
"fine": [
[
8.0,
16.0,
"A product with five reviews was 270% more likely to be bought than one with none. Spiegel Research Center, Northwestern University."
],
[
16.0,
32.0,
"Sample reviews. Free plan: up to 30 review emails a day."
]
],
"end": 32.0
}
};
