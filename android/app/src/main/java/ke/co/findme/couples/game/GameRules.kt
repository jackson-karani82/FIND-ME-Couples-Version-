package ke.co.findme.couples.game

data class Food(val name: String, val asset: String)

object GameRules {
    const val PRICE_KES = 20
    const val TOTAL_CYCLES = 6
    const val ROUNDS_PER_CYCLE = 10
    const val ROUND_SECONDS = 8
    val doorCounts = listOf(12, 11, 10, 9, 8, 7, 6, 5, 4, 3)
    val wheelOne = listOf(
        Food("Ugali","wheel-1/ugali.webp"), Food("Chapo","wheel-1/chapo.webp"), Food("Rice","wheel-1/rice.webp"),
        Food("Matoke","wheel-1/matoke.webp"), Food("Mukimo","wheel-1/mukimo.webp"), Food("Muthokoi","wheel-1/muthokoi.webp"),
        Food("Spaghetti","wheel-1/spaghetti.webp"), Food("Mkate","wheel-1/mkate.webp"), Food("Pilau","wheel-1/pilau.webp"),
        Food("Chipo","wheel-1/chipo.webp"), Food("Mandazi","wheel-1/mandazi.webp"), Food("Pancakes","wheel-1/pancakes.webp")
    )
    val wheelTwo = listOf(
        Food("Sukuma Wiki na Chai","wheel-2/sukuma-wiki-na-chai.webp"), Food("Supu ya Ndengu","wheel-2/supu-ya-ndengu.webp"),
        Food("Uji ya Njugu na Miwa","wheel-2/uji-ya-njugu-na-miwa.webp"), Food("Mayai na Smokie","wheel-2/mayai-na-smokie.webp"),
        Food("Maziwa ya Ngamia","wheel-2/maziwa-ya-ngamia.webp"), Food("Minji na Kanyama","wheel-2/minji-na-kanyama.webp"),
        Food("Mihogo","wheel-2/mihogo.webp"), Food("Fish Wet Fry","wheel-2/fish-wet-fry.webp"),
        Food("Mitura ya 200 bob","wheel-2/mitura-ya-200-bob.webp"), Food("Uji ya Brown na Carrots","wheel-2/uji-ya-brown-na-carrots.webp"),
        Food("Samosa Tatu na Ndimu","wheel-2/samosa-tatu-na-ndimu.webp"), Food("Spinach na Liver Fry","wheel-2/spinach-na-liver-fry.webp"),
        Food("Juice ya Miwa na Ndimu","wheel-2/juice-ya-miwa-na-ndimu.webp"), Food("Nyama Choma Kachumbari","wheel-2/nyama-choma-kachumbari.webp"),
        Food("Avocado Tatu Kubwa","wheel-2/avocado-tatu-kubwa.webp"), Food("Watermelon na Mihogo","wheel-2/watermelon-na-mihogo.webp"),
        Food("Kuku Fry Full","wheel-2/kuku-fry-full.webp"), Food("Picha ya Mbuzi Choma","wheel-2/picha-ya-mbuzi-choma.webp"),
        Food("Madondo na Pilipili Kiasi","wheel-2/madondo-na-pilipili-kiasi.webp"), Food("Kuku Choma Full","wheel-2/kuku-choma-full.webp"),
        Food("Cabbage Nyama Mingi","wheel-2/cabbage-nyama-mingi.webp"), Food("Viazi Nyama Minji Stew","wheel-2/viazi-nyama-minji-stew.webp"),
        Food("Mayai Scrambo","wheel-2/mayai-scrambo.webp"), Food("Picha ya Pesa","wheel-2/picha-ya-pesa.webp")
    )
}
