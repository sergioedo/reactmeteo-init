import WeatherWidget from "./components/WeatherWidget";

function App() {
  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md mx-auto">
        <WeatherWidget />
      </div>
    </main>
  );
}

export default App;
