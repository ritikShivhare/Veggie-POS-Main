import {updateDocumentSeo} from "./seo";
import React, { useState, useEffect } from "react";
import { isMarketingRoute, type MarketingRoute } from "./types";
import { MARKETING_GUIDES } from "../../../shared/marketing-guides";
import { getPageSeo, publicPagePath } from "../../../shared/marketing-seo";
import { BLOG_PATH, BLOG_POSTS, FOOD_COST_PATH, PETPOOJA_COMPARISON_PATH } from "../../../shared/marketing-growth";
import GuidePage from "./pages/GuidePage";
import CafePage from "./pages/CafePage";
import MarketingNav from "./components/MarketingNav";
import MarketingFooter from "./components/MarketingFooter";
import HomePage from "./pages/HomePage";
import ProductPage from "./pages/ProductPage";
import SolutionsPage from "./pages/SolutionsPage";
import RoiPage from "./pages/RoiPage";
import PricingPage from "./pages/PricingPage";
import AboutPage from "./pages/AboutPage";
import ResourcesPage from "./pages/ResourcesPage";
import ContactPage from "./pages/ContactPage";
import FoodCostPage from "./pages/FoodCostPage";
import PetpoojaComparisonPage from "./pages/PetpoojaComparisonPage";
import { BlogIndexPage, BlogPostPage } from "./pages/BlogPages";

interface MarketingAppProps {
  initialRoute?: MarketingRoute;
  onOpenLogin: () => void;
  onOpenLegal: (page: "terms" | "privacy" | "refund-policy") => void;
  onOpenSignup: () => void;
}

export default function MarketingApp({
  initialRoute = "/",
  onOpenLogin,
  onOpenLegal,
  onOpenSignup
}: MarketingAppProps) {
  const [currentRoute, setCurrentRoute] = useState<MarketingRoute>(() => {
    const path = typeof window === "undefined" ? initialRoute : getPageSeo(window.location.href).path;
    return isMarketingRoute(path) ? path : initialRoute;
  });

  useEffect(() => {
    const handlePopState = () => {
      updateDocumentSeo();
      const path = getPageSeo(window.location.href).path;
      if (isMarketingRoute(path)) {
        setCurrentRoute(path);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => { updateDocumentSeo(); }, [currentRoute]);

  const handleNavigate = (route: MarketingRoute) => {
    setCurrentRoute(route);
    window.history.pushState({}, "", publicPagePath(route));
    updateDocumentSeo();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const renderActivePage = () => {
    const guide = MARKETING_GUIDES.find(item => item.path === currentRoute);
    if (guide) return <GuidePage guide={guide} onNavigate={handleNavigate} />;
    const post = BLOG_POSTS.find(item => item.path === currentRoute);
    if (post) return <BlogPostPage post={post} onNavigate={handleNavigate} />;
    switch (currentRoute) {
      case FOOD_COST_PATH:
        return <FoodCostPage />;
      case PETPOOJA_COMPARISON_PATH:
        return <PetpoojaComparisonPage onNavigate={handleNavigate} />;
      case BLOG_PATH:
        return <BlogIndexPage onNavigate={handleNavigate} />;
      case "/solutions/cafes":
        return <CafePage onNavigate={handleNavigate} />;
      case "/product":
        return <ProductPage onNavigate={handleNavigate} />;
      case "/solutions":
        return <SolutionsPage onNavigate={handleNavigate} />;
      case "/roi":
        return <RoiPage onNavigate={handleNavigate} />;
      case "/pricing":
        return <PricingPage onNavigate={handleNavigate} />;
      case "/about":
        return <AboutPage onNavigate={handleNavigate} />;
      case "/resources":
        return <ResourcesPage onNavigate={handleNavigate} />;
      case "/contact":
        return <ContactPage onNavigate={handleNavigate} />;
      case "/":
      default:
        return <HomePage onNavigate={handleNavigate} />;
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1C1E1B] flex flex-col font-sans selection:bg-[#6E8F45]/20 selection:text-[#1C1E1B]">
      {/* Top Navigation */}
      <MarketingNav
        currentRoute={currentRoute}
        onNavigate={handleNavigate}
        onOpenLogin={onOpenLogin}
      />

      {/* Main Content Render */}
      <main className="flex-1">
        {renderActivePage()}
      </main>

      {/* Footer */}
      <MarketingFooter
        onNavigate={handleNavigate}
        onOpenLogin={onOpenLogin}
        onOpenLegal={onOpenLegal}
      />
    </div>
  );
}
