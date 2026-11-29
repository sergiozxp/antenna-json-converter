import unittest
from converter import convert

class TestConverter(unittest.TestCase):
    def test_nec_synthetic(self):
        s="FREQUENCY= 14.2 MHz\nANTENNA INPUT PARAMETERS\n1 20 1 0 0.01 0 73 12 0.01 0 0.01\nRADIATION PATTERNS\n90 0 -999 2.1 2.1 0 90 LINEAR 1\n"
        d=convert(s,"razor2p","demo.out")
        self.assertEqual(len(d),26)
        self.assertEqual(d["frequencies"][0]["resistanceOhm"],73)
        self.assertEqual(d["patternSeries"]["frequencies"][0]["gainDb"],[2.1])
        self.assertIsNone(d["pattern"]["points"][0]["verticalDb"])
    def test_bad(self):
        with self.assertRaises(ValueError):
            convert("NEC ERROR","nec2","bad.out")
    def test_mininec_synthetic(self):
        s="FREQUENCY (MHZ): 7.1\nIMPEDANCE = (50, 2 J)\nPATTERN DATA\n90 0 -999 2 2\n"
        d=convert(s,"mininec","demo.txt")
        self.assertEqual(d["frequencies"][0]["reactanceOhm"],2)
        self.assertEqual(d["maximumGainAtReference"],2)

if __name__=="__main__":
    unittest.main()
