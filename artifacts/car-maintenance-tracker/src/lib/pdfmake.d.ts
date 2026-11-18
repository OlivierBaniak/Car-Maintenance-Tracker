declare module 'pdfmake/build/pdfmake.js' {
  type FontDefinition = {
    normal: string;
    bold?: string;
    italics?: string;
    bolditalics?: string;
  };

  const pdfMake: {
    addVirtualFileSystem(files: Record<string, string>): void;
    addFonts(fonts: Record<string, FontDefinition>): void;
    createPdf(definition: unknown): {
      download(fileName: string): Promise<void>;
    };
  };

  export default pdfMake;
}

declare module 'pdfmake/build/vfs_fonts.js' {
  const pdfFonts: Record<string, string>;
  export default pdfFonts;
}
