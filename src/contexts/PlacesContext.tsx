import React, { createContext, useContext } from "react";
import { useMapsLibrary } from "@vis.gl/react-google-maps";

const PlacesLibraryContext = createContext<google.maps.PlacesLibrary | null>(null);

export const PlacesLibraryBridge: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const placesLib = useMapsLibrary("places");
  return (
    <PlacesLibraryContext.Provider value={placesLib}>
      {children}
    </PlacesLibraryContext.Provider>
  );
};

export function useGooglePlacesLibrary(): google.maps.PlacesLibrary | null {
  return useContext(PlacesLibraryContext);
}
