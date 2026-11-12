import sys
from pathlib import Path

# Los módulos de las Lambdas se importan como en el paquete: desde backend/.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
