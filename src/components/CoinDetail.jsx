import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, TrendingUp, TrendingDown, DollarSign, BarChart3, Share2, Bell, Star } from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  AreaChart
} from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';
import { getCoinDetails } from '../api/coinGecko';

const PriceChart = ({ data }) => {
  const chartData = data.map((price, index) => ({
    time: index,
    value: price
  }));

  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={chartData}>
        <defs>
          <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3}/>
            <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
          </linearGradient>
        </defs>
        <Area type="monotone" dataKey="value" stroke="#3B82F6" fillOpacity={1} fill="url(#colorValue)" />
        <Tooltip
          content={({ active, payload }) => {
            if (active && payload && payload.length) {
              return (
                <div className="bg-white dark:bg-gray-800 p-2 rounded shadow">
                  <p className="text-sm font-medium">
                    ${payload[0].value.toFixed(2)}
                  </p>
                </div>
              );
            }
            return null;
          }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
};

export function CoinDetail() {
  const { id } = useParams();
  const [coin, setCoin] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isNotifying, setIsNotifying] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);

  useEffect(() => {
    if (id) {
      getCoinDetails(id)
        .then(setCoin)
        .finally(() => setLoading(false));

      const interval = setInterval(() => {
        getCoinDetails(id).then(setCoin);
      }, 30000); // Update every 30 seconds

      return () => clearInterval(interval);
    }
  }, [id]);

  const toggleNotification = () => {
    setIsNotifying(!isNotifying);
    // Show notification feedback
    if (!isNotifying) {
      const notification = new Notification("Price Alert Set", {
        body: `You'll be notified of significant price changes for ${coin.name}`,
        icon: coin.image?.large
      });
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${coin.name} Price`,
          text: `Check out ${coin.name}'s price: $${coin.market_data?.current_price?.usd}`,
          url: window.location.href
        });
      } catch (err) {
        setShowShareMenu(true);
      }
    } else {
      setShowShareMenu(true);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <motion.div
          animate={{
            scale: [1, 1.2, 1],
            rotate: [0, 180, 360]
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut"
          }}
          className="w-16 h-16 border-4 border-blue-500 rounded-full border-t-transparent"
        />
      </div>
    );
  }

  if (!coin) {
    return (
      <div className="text-center p-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h2 className="text-2xl font-bold mb-4">Coin not found</h2>
          <Link to="/" className="text-blue-500 hover:text-blue-600 inline-flex items-center">
            <ArrowLeft className="mr-2" /> Back to Home
          </Link>
        </motion.div>
      </div>
    );
  }

  const priceChange = coin.market_data?.price_change_percentage_24h;
  const isPriceUp = priceChange > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="max-w-6xl mx-auto p-6"
    >
      <div className="flex justify-between items-center mb-6">
        <Link
          to="/"
          className="inline-flex items-center text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
        >
          <ArrowLeft className="mr-2 h-5 w-5" />
          Back to Coins
        </Link>
        <div className="flex gap-4">
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setIsFavorite(!isFavorite)}
            className={`p-2 rounded-full ${isFavorite ? 'bg-yellow-100 dark:bg-yellow-900' : 'bg-gray-100 dark:bg-gray-700'}`}
          >
            <Star className={`h-5 w-5 ${isFavorite ? 'text-yellow-500 fill-current' : 'text-gray-500 dark:text-gray-300'}`} />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={toggleNotification}
            className={`p-2 rounded-full ${isNotifying ? 'bg-blue-100 dark:bg-blue-900' : 'bg-gray-100 dark:bg-gray-700'}`}
          >
            <Bell className={`h-5 w-5 ${isNotifying ? 'text-blue-500' : 'text-gray-500 dark:text-gray-300'}`} />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={handleShare}
            className="p-2 rounded-full bg-gray-100 dark:bg-gray-700"
          >
            <Share2 className="h-5 w-5 text-gray-500 dark:text-gray-300" />
          </motion.button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Header Section */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-3 bg-white dark:bg-gray-800 rounded-xl p-6 shadow-lg hover:shadow-xl transition-shadow duration-300"
        >
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="flex items-center gap-4">
              <motion.img
                whileHover={{ scale: 1.1, rotate: 360 }}
                transition={{ duration: 0.5 }}
                src={coin.image?.large}
                alt={coin.name}
                className="w-16 h-16 rounded-full"
              />
              <div>
                <h1 className="text-3xl font-bold">{coin.name}</h1>
                <p className="text-gray-500 dark:text-gray-400">{coin.symbol?.toUpperCase()}</p>
              </div>
            </div>
            <div className="text-right">
              <motion.p
                animate={{
                  scale: [1, 1.02, 1],
                  transition: { duration: 0.5 }
                }}
                className="text-3xl font-bold"
              >
                ${coin.market_data?.current_price?.usd?.toLocaleString()}
              </motion.p>
              <motion.p
                animate={{
                  x: isPriceUp ? [0, 2, 0] : [0, -2, 0],
                }}
                transition={{ duration: 0.5 }}
                className={`flex items-center justify-end ${isPriceUp ? 'text-green-500' : 'text-red-500'}`}
              >
                {isPriceUp ? <TrendingUp className="mr-1" /> : <TrendingDown className="mr-1" />}
                {Math.abs(priceChange).toFixed(2)}%
              </motion.p>
            </div>
          </div>

          {/* Price Chart */}
          <div className="mt-6">
            <PriceChart data={coin.market_data?.sparkline_7d?.price || []} />
          </div>
        </motion.div>

        {/* Market Stats */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-lg">
            <h2 className="text-xl font-semibold mb-4 flex items-center">
              <BarChart3 className="mr-2" /> Market Statistics
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <p className="text-gray-500 dark:text-gray-400 mb-1">Market Cap Rank</p>
                <p className="text-xl font-semibold">#{coin.market_cap_rank}</p>
              </div>
              <div>
                <p className="text-gray-500 dark:text-gray-400 mb-1">Market Cap</p>
                <p className="text-xl font-semibold">
                  ${coin.market_data?.market_cap?.usd?.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-gray-500 dark:text-gray-400 mb-1">24h Trading Volume</p>
                <p className="text-xl font-semibold">
                  ${coin.market_data?.total_volume?.usd?.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-gray-500 dark:text-gray-400 mb-1">Circulating Supply</p>
                <p className="text-xl font-semibold">
                  {coin.market_data?.circulating_supply?.toLocaleString()} {coin.symbol?.toUpperCase()}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-lg">
            <h2 className="text-xl font-semibold mb-4">Price History</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <p className="text-gray-500 dark:text-gray-400 text-sm">1h</p>
                <p className={`text-lg font-semibold ${
                  coin.market_data?.price_change_percentage_1h_in_currency?.usd > 0
                    ? 'text-green-500'
                    : 'text-red-500'
                }`}>
                  {coin.market_data?.price_change_percentage_1h_in_currency?.usd?.toFixed(2)}%
                </p>
              </div>
              <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <p className="text-gray-500 dark:text-gray-400 text-sm">24h</p>
                <p className={`text-lg font-semibold ${
                  coin.market_data?.price_change_percentage_24h > 0
                    ? 'text-green-500'
                    : 'text-red-500'
                }`}>
                  {coin.market_data?.price_change_percentage_24h?.toFixed(2)}%
                </p>
              </div>
              <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <p className="text-gray-500 dark:text-gray-400 text-sm">7d</p>
                <p className={`text-lg font-semibold ${
                  coin.market_data?.price_change_percentage_7d > 0
                    ? 'text-green-500'
                    : 'text-red-500'
                }`}>
                  {coin.market_data?.price_change_percentage_7d?.toFixed(2)}%
                </p>
              </div>
              <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <p className="text-gray-500 dark:text-gray-400 text-sm">30d</p>
                <p className={`text-lg font-semibold ${
                  coin.market_data?.price_change_percentage_30d > 0
                    ? 'text-green-500'
                    : 'text-red-500'
                }`}>
                  {coin.market_data?.price_change_percentage_30d?.toFixed(2)}%
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Additional Info */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-lg">
            <h2 className="text-xl font-semibold mb-4 flex items-center">
              <DollarSign className="mr-2" /> Price Range (24h)
            </h2>
            <div className="space-y-4">
              <div>
                <p className="text-gray-500 dark:text-gray-400 mb-1">Low</p>
                <p className="text-xl font-semibold">
                  ${coin.market_data?.low_24h?.usd?.toLocaleString()}
                </p>
              </div>
              <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full">
                <div
                  className="h-full bg-blue-500 rounded-full"
                  style={{
                    width: `${
                      ((coin.market_data?.current_price?.usd - coin.market_data?.low_24h?.usd) /
                        (coin.market_data?.high_24h?.usd - coin.market_data?.low_24h?.usd)) *
                      100
                    }%`,
                  }}
                ></div>
              </div>
              <div>
                <p className="text-gray-500 dark:text-gray-400 mb-1">High</p>
                <p className="text-xl font-semibold">
                  ${coin.market_data?.high_24h?.usd?.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-lg">
            <h2 className="text-xl font-semibold mb-4">About {coin.name}</h2>
            <div
              className="prose dark:prose-invert max-w-none"
              dangerouslySetInnerHTML={{ __html: coin.description?.en || 'No description available.' }}
            />
          </div>
        </div>
      </div>

      {/* Share Menu */}
      <AnimatePresence>
        {showShareMenu && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-800 p-6 rounded-t-xl shadow-lg"
          >
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Share {coin.name}</h3>
              <button
                onClick={() => setShowShareMenu(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                ×
              </button>
            </div>
            <div className="grid grid-cols-4 gap-4">
              {['Twitter', 'Facebook', 'Telegram', 'Email'].map((platform) => (
                <motion.button
                  key={platform}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="p-4 rounded-lg bg-gray-100 dark:bg-gray-700 text-center"
                >
                  {platform}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}